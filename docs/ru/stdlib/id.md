---
sidebar_position: 10
title: id — уникальные идентификаторы
description: "Генераторы, парсеры и рекомендации по выбору идентификаторов UUID (v4 и v7), ULID, NanoID и 64-битных Snowflake."
status: partial
status_detail: "Наборы тестов разбора, представления, реализаций протоколов (Eq/Ord/Clone/Display/Debug) и генераторов UUID, ULID, NanoID и Snowflake имеют частичное покрытие в интерпретаторе в core-tests/base/{uuid,ulid,nanoid,snowflake} и во всех наборах core-tests/id/{protocols,nanoid,snowflake,ulid,uuid}; нативный паритет AOT продолжает отслеживаться."
locale: "ru"
canonicalId: "stdlib/id"
canonicalSha256: "318608bda4b7e641"
slug: "/ru/docs/stdlib/id"
---

# `core.id` — уникальные идентификаторы {#core-id-unique-identifiers}

`core.id` предоставляет четыре генератора идентификаторов в **Кольце 2 (`data`)**: UUID по RFC 9562 (`uuid`), ULID в кодировке Crockford Base32 (`ulid`), URL-безопасный NanoID (`nanoid`) и 64-битные идентификаторы Snowflake (`snowflake`).

У `core.id` **нет корневых реэкспортов** — всегда подключайте нужный подмодуль явно (`core.id.uuid`, `core.id.ulid`, `core.id.nanoid` или `core.id.snowflake`).

## Выбор формата идентификатора {#choosing-an-identifier-format}

| Модуль | Размер | Канонический текст | Упорядочен по времени | Источник энтропии | Координация | Лучше всего подходит для |
| --- | --- | --- | --- | --- | --- | --- |
| `core.id.uuid` (v4) | 128 бит | 36 символов (`8-4-4-4-12` hex) | Нет | CSPRNG ОС (122 бита) | Не требуется | Межсистемного взаимодействия, где время создания должно оставаться скрытым. |
| `core.id.uuid` (v7) | 128 бит | 36 символов (`8-4-4-4-12` hex) | Да (мс + 12-битный атомарный счётчик) | CSPRNG ОС (62 бита) | Не требуется | Первичных ключей реляционных БД (локальность B-дерева) и совместимости с RFC 9562. |
| `core.id.ulid` | 128 бит | 26 символов (Crockford Base32) | Да (48 бит мс) | CSPRNG ОС (80 бит) | Не требуется | Компактных, URL-безопасных, удобных для копирования ключей, сортируемых по времени. |
| `core.id.nanoid` | Настраиваемый (~126 бит по умолчанию) | 21 символ (`A-Za-z0-9_-` по умолчанию) | Нет | CSPRNG ОС (отклоняющая выборка) | Не требуется | Коротких URL-слагов, публичных токенов ресурсов, пользовательских алфавитов. |
| `core.id.snowflake` | 64 бита | Беззнаковое 64-битное целое | Да (41 бит мс + 12 бит последовательности) | **Отсутствует** (часы + воркер + последовательность) | Уникальный `worker_id` (`0..=1023`) на узел | Компактных 8-байтовых целочисленных первичных ключей и ключей партиционирования в шардированных кластерах. |

## Быстрый старт {#quick-start}

Генерируйте монотонные идентификаторы UUIDv7 по RFC 9562 с обратимым преобразованием их канонического текстового представления наряду с детерминированными ULID в кодировке Crockford Base32:

```verum
mount core.id.uuid.{v7, parse};
mount core.id.ulid.{Ulid, from_parts};

fn main() {
    // Time-ordered, intra-millisecond monotonic RFC 9562 UUIDv7
    let a = v7();
    let b = v7();
    assert_eq(a.version(), 7);
    assert(a < b);

    let wire = a.to_text();
    assert_eq(parse(&wire).unwrap(), a);

    // Deterministic 26-char Crockford Base32 ULID fixture & parse round-trip
    let u = from_parts(1_700_000_000_000, 42);
    let decoded = Ulid.parse(&u.to_text()).unwrap();
    assert_eq(decoded.timestamp_ms(), 1_700_000_000_000_u64);
    assert_eq(decoded, u);
}
```

## `core.id.uuid` — UUID по RFC 9562 {#core-id-uuid-rfc-9562-uuids}

`core.id.uuid` генерирует, форматирует, разбирает и упорядочивает 128-битные UUID. `Uuid` хранит две 64-битные половины в приватных полях и реализует `Clone`, `PartialEq`, `Eq`, `Ord` (лексикографически по 16 байтам в сетевом порядке big-endian), `Display` (канонический hex в нижнем регистре `8-4-4-4-12`) и `Debug`.

- **Версия 4 (`Uuid.new_v4` / `v4`):** 122 бита энтропии CSPRNG ОС плюс биты версии (`0b0100`) и варианта (`0b10`) по RFC 9562.
- **Версия 7 (`Uuid.new_v7` / `v7`):** 48-битная метка времени Unix в миллисекундах (из `SystemTime.now()`), 4-битная версия (`0b0111`), **12-битный общепроцессный атомарный монотонный счётчик** (`rand_a` по RFC 9562 §6.2 Method 1), 2-битный вариант (`0b10`) и 62 случайных бита CSPRNG (`rand_b`). Идентификаторы, выпущенные в пределах одной миллисекунды, сохраняют порядок выпуска; если системные часы идут назад, сохранённая миллисекунда удерживается, а счётчик увеличивается, пока часы не догонят её. При более чем 4096 идентификаторах v7 за одну миллисекунду генератор повторно опрашивает часы и ждёт следующей миллисекунды вместо расходования битов `rand_b`.

### Справочник API UUID {#uuid-api-reference}

| Элемент | Сигнатура | Описание |
| --- | --- | --- |
| `Uuid.new_v4` / `v4` | `fn new_v4() -> Uuid` | Сгенерировать случайный v4 UUID с помощью `core.sys.common.random_bytes`. |
| `Uuid.new_v7` / `v7` | `fn new_v7() -> Uuid` | Сгенерировать упорядоченный по времени, монотонный внутри миллисекунды v7 UUID. |
| `Uuid.nil` / `nil` | `fn nil() -> Uuid` | Вернуть нулевой nil UUID (`00000000-0000-0000-0000-000000000000`, RFC 9562 §5.9). |
| `Uuid.max` / `max` | `fn max() -> Uuid` | Вернуть максимальный max UUID из одних единиц (`ffffffff-ffff-ffff-ffff-ffffffffffff`, RFC 9562 §5.10). |
| `Uuid.is_nil` / `Uuid.is_max` | `fn ...(&self) -> Bool` | Проверить, равны ли все 128 бит нулю (`nil`) или единице (`max`). |
| `Uuid.from_bytes` | `fn from_bytes(buf: &[Byte; 16]) -> Uuid` | Сконструировать из 16 байтов в порядке big-endian. |
| `Uuid.parse` / `parse` | `fn parse(s: &Text) -> Result<Uuid, UuidError>` | Разобрать каноническую 36-символьную hex-строку с дефисами (в верхнем или нижнем регистре). Требует `-` на байтовых смещениях 8, 13, 18 и 23. |
| `Uuid.version` | `fn version(&self) -> Int` | Извлечь 4-битный полубайт версии (`0..=15`; `4` для v4, `7` для v7). |
| `Uuid.to_bytes` | `fn to_bytes(&self) -> [Byte; 16]` | Сериализовать в 16 байтов в порядке big-endian. |
| `Uuid.to_text` | `fn to_text(&self) -> Text` | Отформатировать как канонический hex в нижнем регистре `8-4-4-4-12` с дефисами. |
| `UuidError` | `{ position: Int, message: Text }` (приватные поля) | Ошибка разбора, реализующая `Display`, `Debug`, `PartialEq` и `Eq`. |

### Пример UUID {#uuid-example}

```verum
mount core.id.uuid.{Uuid, v4, v7, parse};

fn main() {
    let a = v7();
    let b = v7();
    assert_eq(a.version(), 7);
    assert(a < b);

    let token = v4();
    let wire = token.to_text();
    let decoded = parse(&wire).unwrap();
    assert_eq(token, decoded);

    // Лексикографический побайтовый порядок: 0x7f... идёт перед 0x80...
    let lo = Uuid.parse(&"7fffffff-ffff-ffff-ffff-ffffffffffff").unwrap();
    let hi = Uuid.parse(&"80000000-0000-0000-0000-000000000000").unwrap();
    assert(lo < hi);
}
```

## `core.id.ulid` — ULID в кодировке Crockford Base32 {#core-id-ulid-crockford-base32-ulids}

ULID упаковывает 48-битную метку времени Unix в миллисекундах, за которой следуют 80 бит случайности CSPRNG ОС, в 128 бит, отображаемых как 26 заглавных символов Crockford Base32 (`0-9`, `A-Z`, кроме `I`, `L`, `O`, `U`).

`Ulid.parse` и `parse` принимают ввод в Crockford Base32 без учёта регистра и сопоставляют псевдонимы `I`/`L` с `1`, а `O` — с `0`. Старшая цифра должна декодироваться в `0..=7`; значения `8..=31` выходят за пределы 128 бит и возвращают `UlidError.Overflow` согласно [спецификации ULID](https://github.com/ulid/spec#overflow-errors-when-parsing-base32-strings).

### Справочник API ULID {#ulid-api-reference}

| Элемент | Сигнатура | Описание |
| --- | --- | --- |
| `ULID_ALPHABET` | `const ULID_ALPHABET: [Byte; 32]` | Канонический 32-байтовый алфавит Crockford Base32. |
| `Ulid.new` / `Ulid.now` / `generate` | `fn new() -> Ulid` | Сгенерировать новый ULID из `SystemTime.now()` и 10 байт CSPRNG ОС. |
| `Ulid.parse` / `parse` | `fn parse(s: &Text) -> Result<Ulid, UlidError>` | Декодировать 26-символьную строку Crockford Base32. |
| `Ulid.from_parts` | `fn from_parts(timestamp_ms: UInt64, rand: &[Byte; 10]) -> Ulid` | Сконструировать из явной 48-битной метки времени и 10-байтовой случайной полезной нагрузки. Паникует, если `timestamp_ms > 0xFFFFFFFFFFFF_u64`. |
| `Ulid.from_parts_seeded` | `fn from_parts_seeded(timestamp_ms: UInt64, rand_seed: UInt64) -> Ulid` | Детерминированный тестовый конструктор, помещающий 8 байтов little-endian от `rand_seed` в первые 8 случайных байтов (последние 2 байта — нули). |
| `from_parts` *(свободная функция)* | `fn from_parts(timestamp_ms: Int, rand_seed: Int) -> Ulid` | Псевдоним свободной функции для `Ulid.from_parts_seeded` (отрицательные входы приводятся к `0_u64`). |
| `Ulid.nil` | `fn nil() -> Ulid` | Вернуть нулевой nil ULID (`00000000000000000000000000`). |
| `Ulid.is_nil` | `fn is_nil(&self) -> Bool` | Вернуть `true` тогда и только тогда, когда все 128 бит равны нулю. |
| `Ulid.from_bytes` | `fn from_bytes(buf: &[Byte; 16]) -> Ulid` | Сконструировать из 16 байтов в порядке big-endian (6 байтов метки времени + 10 байтов случайных данных). |
| `Ulid.to_bytes` | `fn to_bytes(&self) -> [Byte; 16]` | Сериализовать в 16 байтов в порядке big-endian. |
| `Ulid.timestamp_ms` | `fn timestamp_ms(&self) -> UInt64` | Извлечь 48-битную метку времени Unix в миллисекундах. |
| `Ulid.to_text` | `fn to_text(&self) -> Text` | Отформатировать в виде 26 заглавных символов Crockford Base32 (также используется в `Display`). |
| `UlidError` | `InvalidLength(Int)` или `InvalidCharacter(Byte)` или `Overflow` | Ошибка разбора, реализующая `Display`, `Debug`, `PartialEq` и `Eq`. |

`Ulid` реализует `Clone`, `PartialEq`, `Eq`, `Ord` (лексикографический 128-битный порядок big-endian, совпадающий с Crockford Base32), `Display` и `Debug`.

:::caution{title="Ulid.from_parts и свободная функция from_parts"}
Статический метод `Ulid.from_parts(timestamp_ms: UInt64, rand: &[Byte; 10])` принимает явный 10-байтовый массив случайных байтов, тогда как свободная функция `core.id.ulid.from_parts(timestamp_ms: Int, rand_seed: Int)` переадресует вызов в `Ulid.from_parts_seeded`.
:::

### Пример ULID {#ulid-example}

```verum
mount core.id.ulid.{Ulid, UlidError, from_parts};

fn main() {
    let parsed = Ulid.parse(&"014d2pf2db20s58xmrqbefw492").unwrap();
    assert_eq(parsed.timestamp_ms(), 0x0123456789ab_u64);
    assert_eq(parsed.to_text(), "014D2PF2DB20S58XMRQBEFW492");
    assert(Ulid.parse(&"80000000000000000000000000") is Result.Err(UlidError.Overflow));

    // Детерминированная тестовая фикстура через свободную функцию с сидом:
    let zero = from_parts(0, 0);
    assert_eq(zero.to_text(), "00000000000000000000000000");
}
```

## `core.id.nanoid` — компактные URL-безопасные идентификаторы {#core-id-nanoid-compact-url-safe-ids}

`core.id.nanoid` генерирует короткие случайные строки с использованием несмещённой отклоняющей выборки (rejection sampling) по битовой маске степени двойки поверх байтов CSPRNG ОС (`core.sys.common.random_bytes`). Стандартный 21-символьный URL-безопасный алфавит (`A-Z`, `a-z`, `0-9`, `_`, `-`) даёт 126 бит энтропии.

### Справочник API NanoID {#nanoid-api-reference}

| Элемент | Сигнатура | Описание |
| --- | --- | --- |
| `NANOID_DEFAULT_LENGTH` / `DEFAULT_LEN` | `const ...: Int = 21` | Длина по умолчанию (21 символ = 126 бит на алфавите из 64 символов). |
| `NANOID_ALPHABET` | `const NANOID_ALPHABET: [Byte; 64]` | Стандартный URL-безопасный алфавит (`A-Za-z0-9_-`). |
| `NANOID_DEFAULT_ALPHABET` | `const NANOID_DEFAULT_ALPHABET: &[Byte; 64]` | Ссылочный псевдоним на `NANOID_ALPHABET`. |
| `generate` | `fn generate() -> Text` | Сгенерировать 21-символьный URL-безопасный идентификатор. |
| `generate_len` / `generate_with_length` | `fn generate_len(n: Int) -> Text` | Сгенерировать URL-безопасный идентификатор длиной `n` символов. |
| `generate_with_alphabet` | `fn generate_with_alphabet(alphabet: &[Byte], n: Int) -> Text` | Выбрать `n` скаляров Unicode равномерно из алфавита UTF-8 размером до 256 скаляров (не более 1024 сырых байтов). |

**Правила валидации алфавита:**

- Пустой `alphabet` или `n <= 0` возвращают пустой `Text` без запроса энтропии.
- Некорректный UTF-8, длина в сырых байтах свыше `1024` или более `256` скаляров Unicode вызывают панику ещё до запроса энтропии.
- Каждая выбранная позиция порождает один целый скаляр Unicode; например, `generate_with_alphabet("é".as_bytes(), 4)` возвращает `"éééé"`.

### Пример NanoID {#nanoid-example}

```verum
mount core.id.nanoid.{generate, generate_len, generate_with_alphabet};

fn main() {
    let slug = generate();
    assert_eq(slug.len(), 21);

    let short = generate_len(10);
    assert_eq(short.len(), 10);

    let hex_id = generate_with_alphabet(b"0123456789abcdef", 16);
    assert_eq(hex_id.len(), 16);
}
```

## `core.id.snowflake` — 64-битные упорядоченные по времени идентификаторы {#core-id-snowflake-64-bit-time-ordered-ids}

Идентификатор Snowflake упаковывает три беззнаковых поля в положительное 64-битное целое число, **не используя случайную энтропию**:

```text
bit 63      : 0 (всегда неотрицателен при чтении как знаковый Int64)
bits 62..22 : 41-битное смещение в миллисекундах от заданной epoch_ms (~69.7 лет)
bits 21..12 : 10-битный worker_id (0..=1023)
bits 11..0  : 12-битный счётчик последовательности в миллисекунде (0..=4095)
```

Если системные часы пошли назад (`now_ms < last_ts_ms`), `next_id` возвращает `SnowflakeError.ClockRegressed(delta_ms)` вместо выдачи немонотонного идентификатора. Если системные часы показывают время раньше настроенной эпохи (`now_ms < epoch_ms`), `next_id` возвращает `SnowflakeError.ClockBeforeEpoch(delta_ms)`. Когда все 4096 слотов последовательности внутри одной миллисекунды исчерпаны, `next_id` ожидает в активном цикле до наступления следующей миллисекунды.

### Справочник API Snowflake {#snowflake-api-reference}

| Элемент | Сигнатура / Значение | Описание |
| --- | --- | --- |
| `WORKER_BITS` / `SEQUENCE_BITS` | `10` / `12` (`Int`) | Битовая ширина полей идентификатора воркера и последовательности. |
| `MAX_WORKER` / `MAX_SEQUENCE` | `1023_u64` / `4095_u64` (`UInt64`) | Включительные верхние границы идентификатора воркера и последовательности за мс. |
| `WORKER_SHIFT` / `TIMESTAMP_SHIFT` | `12_u64` / `22_u64` (`UInt64`) | Битовые сдвиги внутри 64-битного идентификатора. |
| `DEFAULT_EPOCH_MS` | `1_288_834_974_657_u64` | Эпоха Twitter по умолчанию (`2010-11-04T01:42:54.657Z`). |
| `Snowflake.new` / `with_epoch` | `fn new(epoch_ms: UInt64, worker_id: UInt64) -> Result<Snowflake, SnowflakeError>` | Создать генератор с пользовательской эпохой; отклоняет `worker_id > 1023`. |
| `Snowflake.using_default_epoch` / `using_default_epoch` | `fn using_default_epoch(worker_id: UInt64) -> Result<Snowflake, SnowflakeError>` | Создать с `DEFAULT_EPOCH_MS`. |
| `Snowflake.next_id` | `fn next_id(&mut self) -> Result<UInt64, SnowflakeError>` | Выдать следующий строго возрастающий 64-битный идентификатор. |
| `Snowflake.worker_id` / `epoch_ms` | `fn ...(&self) -> UInt64` | Прочитать привязанный к генератору идентификатор воркера или эпоху. |
| `parse` | `fn parse(id: UInt64, epoch_ms: UInt64) -> SnowflakeParts` | Разложить 64-битный идентификатор на метку времени, идентификатор воркера и последовательность. |
| `SnowflakeParts` | `timestamp_ms()`, `worker_id()`, `sequence()` (`-> UInt64`) | Декодированное представление только для чтения (приватные поля; реализует `PartialEq`, `Eq`, `Debug`). |
| `SnowflakeError` | `WorkerIdOutOfRange(UInt64)` или `ClockRegressed(UInt64)` или `ClockBeforeEpoch(UInt64)` | Тип ошибки, реализующий `Display`, `Debug`, `PartialEq` и `Eq`. |

### Пример Snowflake {#snowflake-example}

```verum
mount core.id.snowflake.{Snowflake, parse, DEFAULT_EPOCH_MS};

fn main() {
    let mut gen = Snowflake.using_default_epoch(7_u64).unwrap();
    let id = gen.next_id().unwrap();
    let parts = parse(id, DEFAULT_EPOCH_MS);

    assert(parts.timestamp_ms() >= DEFAULT_EPOCH_MS);
    assert_eq(parts.worker_id(), 7_u64);
    assert_eq(parts.sequence(), 0_u64);
}
```

## Граница безопасности: идентификатор — не секрет {#security-boundary-an-identifier-is-not-a-secret}

:::warning{title="Источники энтропии и утечка информации"}
- `uuid`, `ulid` и `nanoid` берут случайные байты напрямую из CSPRNG ОС через `core.sys.common.random_bytes` и **вызывают панику**, если энтропия ядра недоступна, вместо того чтобы выдавать идентификаторы с нулевой энтропией.
- `snowflake` использует **ноль случайной энтропии** — его вывод полностью определяется календарным временем, идентификатором воркера и порядковым номером.
- `uuid` v7, `ulid` и `snowflake` по замыслу встраивают метки времени создания; любой обладатель такого идентификатора может прочитать время его выпуска (а для `snowflake` — также оценить топологию воркеров и интенсивность генерации).
- Не используйте форматы `core.id` в качестве криптографических ключей, MAC или секретов сброса пароля. Используйте [`core.random.secure`](/ru/docs/stdlib/random) для секретного материала, [`core.hash`](/ru/docs/stdlib/hash) — для контентной адресации и [`core.mac`](/ru/docs/stdlib/mac) — для аутентифицированных тегов.
:::

## Статус по модулям {#per-module-status}

| Файл | Статус | Примечания |
| --- | --- | --- |
| `uuid.vr` | **partial** | [core-tests/base/uuid](https://github.com/verum-lang/verum/tree/main/core-tests/base/uuid) и [core-tests/id/protocols](https://github.com/verum-lang/verum/tree/main/core-tests/id/protocols) — `Uuid.parse`, `from_bytes`/`to_bytes`, `nil`/`max`, `Display`/`Debug`, упорядочение и генерация v4/v7 покрыты в интерпретаторе. |
| `ulid.vr` | **partial** | [core-tests/base/ulid](https://github.com/verum-lang/verum/tree/main/core-tests/base/ulid) и [core-tests/id/protocols](https://github.com/verum-lang/verum/tree/main/core-tests/id/protocols) — интерпретатор покрывает генерацию, форматирование, разбор, `nil`/`from_bytes`/`to_bytes` и `Clone`/`Eq`/`Ord`/`Display`/`Debug`; нативный паритет AOT для аргументов фиксированных массивов продолжает отслеживаться. |
| `nanoid.vr` | **partial** | [core-tests/base/nanoid](https://github.com/verum-lang/verum/tree/main/core-tests/base/nanoid) — покрывает стандартный URL-безопасный алфавит, пользовательскую длину и валидацию алфавита UTF-8. |
| `snowflake.vr` | **partial** | [core-tests/base/snowflake](https://github.com/verum-lang/verum/tree/main/core-tests/base/snowflake) — модульный, property-, интеграционный и регрессионный наборы покрывают валидацию `Snowflake.new`, константы раскладки, `SnowflakeError`, тождественность разбора/сборки и методы доступа `SnowflakeParts`. |

## См. также {#see-also}

- [`core.random`](/ru/docs/stdlib/random) — байты CSPRNG ОС (`secure`) и воспроизводимые ГПСЧ (`deterministic`).
- [`core.hash`](/ru/docs/stdlib/hash) — криптографическое и быстрое хеширование для контентной адресации.
- [`core.mac`](/ru/docs/stdlib/mac) — ключевые коды аутентификации сообщений.
- [`core.time`](/ru/docs/stdlib/time) — календарное `SystemTime` и монотонное `Instant`.
