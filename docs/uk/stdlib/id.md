---
sidebar_position: 10
title: "id — унікальні ідентифікатори"
description: "Генератори, парсери та рекомендації щодо вибору ідентифікаторів UUID (v4 і v7), ULID, NanoID і 64-бітного Snowflake."
status: partial
status_detail: "Набори розбору, розмітки, реалізацій протоколів (Eq/Ord/Clone/Display/Debug) та генераторів UUID, ULID, NanoID і Snowflake мають часткове покриття в інтерпретаторі в межах core-tests/base/{uuid,ulid,nanoid,snowflake} та всіх наборів core-tests/id/{protocols,nanoid,snowflake,ulid,uuid}; нативний паритет AOT залишається на відстеженні."
locale: "uk"
canonicalId: "stdlib/id"
canonicalSha256: "318608bda4b7e641"
slug: "/uk/docs/stdlib/id"
---

# `core.id` — Унікальні ідентифікатори {#core-id-unique-identifiers}

`core.id` надає чотири генератори ідентифікаторів у **Кільці 2 (data)**: UUID стандарту RFC 9562 (`uuid`), ULID у кодуванні Crockford Base32 (`ulid`), URL-безпечні NanoID (`nanoid`) та 64-бітні ідентифікатори Snowflake (`snowflake`).

`core.id` **не має кореневих реекспортів** — завжди підключайтеся через конкретний підмодуль (`core.id.uuid`, `core.id.ulid`, `core.id.nanoid` або `core.id.snowflake`).

## Вибір формату ідентифікатора {#choosing-an-identifier-format}

| Модуль | Розмір | Канонічний текст | Упорядковані за часом | Джерело ентропії | Координація | Найкраще для |
| --- | --- | --- | --- | --- | --- | --- |
| `core.id.uuid` (v4) | 128 бітів | 36 символів (`8-4-4-4-12` hex) | Ні | CSPRNG ОС (122 біти) | Немає | Міжсистемної взаємодії, де час створення має лишатися прихованим. |
| `core.id.uuid` (v7) | 128 бітів | 36 символів (`8-4-4-4-12` hex) | Так (мс + 12-бітний атомарний лічильник) | CSPRNG ОС (62 біти) | Немає | Первинних ключів реляційних БД (локальність B-дерева) та сумісності з RFC 9562. |
| `core.id.ulid` | 128 бітів | 26 символів (Crockford Base32) | Так (48-бітні мс) | CSPRNG ОС (80 бітів) | Немає | Компактних, URL-безпечних, зручних для копіювання ключів із сортуванням за часом. |
| `core.id.nanoid` | Налаштовуваний (~126 бітів типово) | 21 символ (`A-Za-z0-9_-` типово) | Ні | CSPRNG ОС (відхилювальна вибірка) | Немає | Коротких фрагментів URL, публічних токенів ресурсів, власних алфавітів. |
| `core.id.snowflake` | 64 біти | Беззнакове 64-бітне ціле | Так (41-бітні мс + 12-бітна послідовність) | **Немає** (годинник + воркер + послідовність) | Унікальний `worker_id` (`0..=1023`) на вузол | Компактних 8-байтових цілочисельних первинних ключів і ключів партиціювання в шардованих кластерах. |

## Швидкий старт {#quick-start}

Генеруйте монотонні ідентифікатори UUIDv7 стандарту RFC 9562 з оборотним перетворенням їхнього канонічного текстового подання поряд із детермінованими ULID у кодуванні Crockford Base32:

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

## `core.id.uuid` — UUID стандарту RFC 9562 {#core-id-uuid-rfc-9562-uuids}

`core.id.uuid` генерує, форматує, розбирає та впорядковує 128-бітні UUID. `Uuid` зберігає дві 64-бітні половини приватно та реалізує `Clone`, `PartialEq`, `Eq`, `Ord` (лексикографічно за 16 байтами в мережевому порядку big-endian), `Display` (канонічний hex у нижньому регістрі `8-4-4-4-12`) і `Debug`.

- **Версія 4 (`Uuid.new_v4` / `v4`):** 122 біти ентропії CSPRNG ОС плюс біти версії (`0b0100`) та варіанта (`0b10`) за RFC 9562.
- **Версія 7 (`Uuid.new_v7` / `v7`):** 48-бітна мітка часу Unix у мілісекундах (із `SystemTime.now()`), 4-бітна версія (`0b0111`), **12-бітний загальнопроцесний атомарний монотонний лічильник** (`rand_a`, за RFC 9562 §6.2 метод 1), 2-бітний варіант (`0b10`) і 62 випадкові біти CSPRNG (`rand_b`). Ідентифікатори, випущені в межах однієї мілісекунди, зберігають порядок випуску; якщо системний годинник іде назад, збережена мілісекунда утримується сталою, а лічильник зростає, доки годинник його не наздожене. За >4 096 v7 ID протягом однієї мілісекунди генератор повторно зчитує годинник і чекає наступної мілісекунди, а не витрачає біти `rand_b`.

### Довідник API UUID {#uuid-api-reference}

| Елемент | Сигнатура | Опис |
| --- | --- | --- |
| `Uuid.new_v4` / `v4` | `fn new_v4() -> Uuid` | Генерує випадковий v4 UUID через `core.sys.common.random_bytes`. |
| `Uuid.new_v7` / `v7` | `fn new_v7() -> Uuid` | Генерує впорядкований за часом, монотонний усередині мілісекунди v7 UUID. |
| `Uuid.nil` / `nil` | `fn nil() -> Uuid` | Повертає повністю нульовий nil UUID (`00000000-0000-0000-0000-000000000000`, RFC 9562 §5.9). |
| `Uuid.max` / `max` | `fn max() -> Uuid` | Повертає максимальний max UUID із самих одиниць (`ffffffff-ffff-ffff-ffff-ffffffffffff`, RFC 9562 §5.10). |
| `Uuid.is_nil` / `Uuid.is_max` | `fn ...(&self) -> Bool` | Перевіряє, чи всі 128 бітів дорівнюють нулю (`nil`) або одиниці (`max`). |
| `Uuid.from_bytes` | `fn from_bytes(buf: &[Byte; 16]) -> Uuid` | Конструює з 16 байтів big-endian. |
| `Uuid.parse` / `parse` | `fn parse(s: &Text) -> Result<Uuid, UuidError>` | Розбирає канонічний 36-символьний hex із дефісами (верхній або нижній регістр). Вимагає `-` на байтових зсувах 8, 13, 18 і 23. |
| `Uuid.version` | `fn version(&self) -> Int` | Витягує 4-бітний нібл версії (`0..=15`; `4` для v4, `7` для v7). |
| `Uuid.to_bytes` | `fn to_bytes(&self) -> [Byte; 16]` | Серіалізує у 16 байтів big-endian. |
| `Uuid.to_text` | `fn to_text(&self) -> Text` | Форматує як канонічний `8-4-4-4-12` hex у нижньому регістрі з дефісами. |
| `UuidError` | `{ position: Int, message: Text }` (приватні поля) | Помилка розбору, що реалізує `Display`, `Debug`, `PartialEq` та `Eq`. |

### Приклад UUID {#uuid-example}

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

    // Лексикографічне впорядкування за байтами: 0x7f... іде перед 0x80...
    let lo = Uuid.parse(&"7fffffff-ffff-ffff-ffff-ffffffffffff").unwrap();
    let hi = Uuid.parse(&"80000000-0000-0000-0000-000000000000").unwrap();
    assert(lo < hi);
}
```

## `core.id.ulid` — ULID у форматі Crockford Base32 {#core-id-ulid-crockford-base32-ulids}

ULID пакує 48-бітну мітку часу Unix у мілісекундах із подальшими 80 бітами випадковості CSPRNG ОС у 128 бітів, які подаються як 26 великих символів Crockford Base32 (`0-9`, `A-Z` без `I`, `L`, `O`, `U`).

`Ulid.parse` і `parse` приймають нечутливе до регістру введення Crockford Base32 та зіставляють псевдоніми `I`/`L` із `1`, а `O` — із `0`. Початкова цифра повинна декодуватися в `0..=7`; значення `8..=31` перевищують 128 бітів і повертають `UlidError.Overflow` згідно зі [специфікацією ULID](https://github.com/ulid/spec#overflow-errors-when-parsing-base32-strings).

### Довідник API ULID {#ulid-api-reference}

| Елемент | Сигнатура | Опис |
| --- | --- | --- |
| `ULID_ALPHABET` | `const ULID_ALPHABET: [Byte; 32]` | Канонічний 32-байтовий алфавіт Crockford Base32. |
| `Ulid.new` / `Ulid.now` / `generate` | `fn new() -> Ulid` | Генерує свіжий ULID із `SystemTime.now()` і 10 байтів CSPRNG ОС. |
| `Ulid.parse` / `parse` | `fn parse(s: &Text) -> Result<Ulid, UlidError>` | Декодує 26-символьний рядок Crockford Base32. |
| `Ulid.from_parts` | `fn from_parts(timestamp_ms: UInt64, rand: &[Byte; 10]) -> Ulid` | Конструює з явної 48-бітної мітки часу та 10-байтового випадкового корисного навантаження. Панікує, якщо `timestamp_ms > 0xFFFFFFFFFFFF_u64`. |
| `Ulid.from_parts_seeded` | `fn from_parts_seeded(timestamp_ms: UInt64, rand_seed: UInt64) -> Ulid` | Детермінований тестовий конструктор, що записує 8 байтів little-endian значення `rand_seed` у перші 8 випадкових байтів (останні 2 байти нульові). |
| `from_parts` *(вільна функція)* | `fn from_parts(timestamp_ms: Int, rand_seed: Int) -> Ulid` | Псевдонім у вигляді вільної функції для `Ulid.from_parts_seeded` (обмежує від'ємні входи до `0_u64`). |
| `Ulid.nil` | `fn nil() -> Ulid` | Повертає повністю нульовий nil ULID (`00000000000000000000000000`). |
| `Ulid.is_nil` | `fn is_nil(&self) -> Bool` | Повертає `true` тоді і лише тоді, коли всі 128 бітів дорівнюють нулю. |
| `Ulid.from_bytes` | `fn from_bytes(buf: &[Byte; 16]) -> Ulid` | Конструює з 16 байтів big-endian (6-байтова мітка часу + 10-байтова випадковість). |
| `Ulid.to_bytes` | `fn to_bytes(&self) -> [Byte; 16]` | Серіалізує у 16 байтів big-endian. |
| `Ulid.timestamp_ms` | `fn timestamp_ms(&self) -> UInt64` | Витягує 48-бітну мітку часу Unix у мілісекундах. |
| `Ulid.to_text` | `fn to_text(&self) -> Text` | Форматує як 26 великих символів Crockford Base32 (також використовується в `Display`). |
| `UlidError` | `InvalidLength(Int)` або `InvalidCharacter(Byte)` або `Overflow` | Помилка розбору, що реалізує `Display`, `Debug`, `PartialEq` та `Eq`. |

`Ulid` реалізує `Clone`, `PartialEq`, `Eq`, `Ord` (лексикографічний 128-бітний порядок big-endian, що збігається з Crockford Base32), `Display` і `Debug`.

:::caution{title="Ulid.from_parts проти вільної функції from_parts"}
Статичний метод `Ulid.from_parts(timestamp_ms: UInt64, rand: &[Byte; 10])` приймає явний 10-байтовий випадковий масив, тоді як вільна функція `core.id.ulid.from_parts(timestamp_ms: Int, rand_seed: Int)` переадресовує до `Ulid.from_parts_seeded`.
:::

### Приклад ULID {#ulid-example}

```verum
mount core.id.ulid.{Ulid, UlidError, from_parts};

fn main() {
    let parsed = Ulid.parse(&"014d2pf2db20s58xmrqbefw492").unwrap();
    assert_eq(parsed.timestamp_ms(), 0x0123456789ab_u64);
    assert_eq(parsed.to_text(), "014D2PF2DB20S58XMRQBEFW492");
    assert(Ulid.parse(&"80000000000000000000000000") is Result.Err(UlidError.Overflow));

    // Детермінована тестова фікстура через вільну функцію із зерном:
    let zero = from_parts(0, 0);
    assert_eq(zero.to_text(), "00000000000000000000000000");
}
```

## `core.id.nanoid` — Компактні URL-безпечні ідентифікатори {#core-id-nanoid-compact-url-safe-ids}

`core.id.nanoid` генерує короткі випадкові рядки, застосовуючи незміщену відхилювальну вибірку за бітовою маскою степеня двійки над байтами CSPRNG ОС (`core.sys.common.random_bytes`). Типовий 21-символьний URL-безпечний алфавіт (`A-Z`, `a-z`, `0-9`, `_`, `-`) забезпечує 126 бітів ентропії.

### Довідник API NanoID {#nanoid-api-reference}

| Елемент | Сигнатура | Опис |
| --- | --- | --- |
| `NANOID_DEFAULT_LENGTH` / `DEFAULT_LEN` | `const ...: Int = 21` | Типова довжина (21 символ = 126 бітів на 64 символах). |
| `NANOID_ALPHABET` | `const NANOID_ALPHABET: [Byte; 64]` | Типовий URL-безпечний алфавіт (`A-Za-z0-9_-`). |
| `NANOID_DEFAULT_ALPHABET` | `const NANOID_DEFAULT_ALPHABET: &[Byte; 64]` | Посилальний псевдонім на `NANOID_ALPHABET`. |
| `generate` | `fn generate() -> Text` | Генерує 21-символьний URL-безпечний ID. |
| `generate_len` / `generate_with_length` | `fn generate_len(n: Int) -> Text` | Генерує `n`-символьний URL-безпечний ID. |
| `generate_with_alphabet` | `fn generate_with_alphabet(alphabet: &[Byte], n: Int) -> Text` | Рівномірно вибирає `n` скалярів Unicode з UTF-8 `alphabet` обсягом до 256 скалярів (щонайбільше 1024 сирих байти). |

**Правила валідації алфавіту:**

- Порожній `alphabet` або `n <= 0` повертає порожній `Text`, не запитуючи ентропію.
- Некоректний UTF-8, довжина в сирих байтах понад `1024` або понад `256` скалярів Unicode спричиняють паніку ще до запиту ентропії.
- Кожна вибрана позиція видає один повний скаляр Unicode; наприклад, `generate_with_alphabet("é".as_bytes(), 4)` повертає `"éééé"`.

### Приклад NanoID {#nanoid-example}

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

## `core.id.snowflake` — 64-бітні впорядковані за часом ідентифікатори {#core-id-snowflake-64-bit-time-ordered-ids}

Ідентифікатор Snowflake пакує три беззнакові поля у додатне 64-бітне ціле число **без жодної випадкової ентропії**:

```text
біт 63      : 0 (завжди невід'ємний при читанні як знаковий Int64)
біти 62..22 : 41-бітне зміщення в мілісекундах від налаштованої epoch_ms (~69.7 років)
біти 21..12 : 10-бітний worker_id (0..=1023)
біти 11..0  : 12-бітна по-мілісекундна послідовність (0..=4095)
```

Якщо системний годинник іде назад (`now_ms < last_ts_ms`), `next_id` повертає `SnowflakeError.ClockRegressed(delta_ms)` замість видачі немонотонного ідентифікатора. Якщо системний годинник передує налаштованій епосі (`now_ms < epoch_ms`), `next_id` повертає `SnowflakeError.ClockBeforeEpoch(delta_ms)`. Коли всі 4 096 слотів послідовності в одній мілісекунді вичерпано, `next_id` активно очікує (busy-spin) до наступного такту мілісекунди.

### Довідник API Snowflake {#snowflake-api-reference}

| Елемент | Сигнатура / Значення | Опис |
| --- | --- | --- |
| `WORKER_BITS` / `SEQUENCE_BITS` | `10` / `12` (`Int`) | Бітові ширини полів ідентифікатора воркера та послідовності. |
| `MAX_WORKER` / `MAX_SEQUENCE` | `1023_u64` / `4095_u64` (`UInt64`) | Включні верхні межі для ідентифікатора воркера та послідовності на мс. |
| `WORKER_SHIFT` / `TIMESTAMP_SHIFT` | `12_u64` / `22_u64` (`UInt64`) | Зсуви бітів усередині 64-бітного ідентифікатора. |
| `DEFAULT_EPOCH_MS` | `1_288_834_974_657_u64` | Типова епоха Twitter (`2010-11-04T01:42:54.657Z`). |
| `Snowflake.new` / `with_epoch` | `fn new(epoch_ms: UInt64, worker_id: UInt64) -> Result<Snowflake, SnowflakeError>` | Конструює генератор із власною епохою; відхиляє `worker_id > 1023`. |
| `Snowflake.using_default_epoch` / `using_default_epoch` | `fn using_default_epoch(worker_id: UInt64) -> Result<Snowflake, SnowflakeError>` | Конструює з використанням `DEFAULT_EPOCH_MS`. |
| `Snowflake.next_id` | `fn next_id(&mut self) -> Result<UInt64, SnowflakeError>` | Видає наступний строго зростаючий 64-бітний ідентифікатор. |
| `Snowflake.worker_id` / `epoch_ms` | `fn ...(&self) -> UInt64` | Зчитує прив'язаний ідентифікатор воркера або епоху генератора. |
| `parse` | `fn parse(id: UInt64, epoch_ms: UInt64) -> SnowflakeParts` | Декомпонує 64-бітний ідентифікатор на мітку часу, ідентифікатор воркера та послідовність. |
| `SnowflakeParts` | `timestamp_ms()`, `worker_id()`, `sequence()` (`-> UInt64`) | Декодоване подання лише для читання (приватні поля; реалізує `PartialEq`, `Eq`, `Debug`). |
| `SnowflakeError` | `WorkerIdOutOfRange(UInt64)` або `ClockRegressed(UInt64)` або `ClockBeforeEpoch(UInt64)` | Тип помилки, що реалізує `Display`, `Debug`, `PartialEq` та `Eq`. |

### Приклад Snowflake {#snowflake-example}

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

## Межа безпеки: ідентифікатор — це не секрет {#security-boundary-an-identifier-is-not-a-secret}

:::warning{title="Джерела ентропії та витік інформації"}
- `uuid`, `ulid` та `nanoid` отримують свої випадкові байти безпосередньо з CSPRNG ОС через `core.sys.common.random_bytes` і **панікують**, якщо ентропія ядра недоступна, замість видавати ідентифікатори з нульовою ентропією.
- `snowflake` черпає **нуль випадкової ентропії** — його результат повністю визначається системним часом, ідентифікатором воркера та порядковим номером.
- `uuid` v7, `ulid` та `snowflake` за задумом вбудовують мітки часу створення; будь-хто, хто має ідентифікатор, може прочитати, коли його було видано (а для `snowflake` — ще й оцінити топологію воркерів і швидкість випуску).
- Не використовуйте жоден формат із `core.id` як криптографічний ключ, MAC або секрет скидання пароля. Використовуйте [`core.random.secure`](/uk/docs/stdlib/random) для секретного матеріалу, [`core.hash`](/uk/docs/stdlib/hash) для адресації за вмістом та [`core.mac`](/uk/docs/stdlib/mac) для автентифікованих тегів.
:::

## Помодульний статус {#per-module-status}

| Файл | Статус | Примітки |
| --- | --- | --- |
| `uuid.vr` | **partial** | [core-tests/base/uuid](https://github.com/verum-lang/verum/tree/main/core-tests/base/uuid) і [core-tests/id/protocols](https://github.com/verum-lang/verum/tree/main/core-tests/id/protocols) — `Uuid.parse`, `from_bytes`/`to_bytes`, `nil`/`max`, `Display`/`Debug`, впорядкування та генерація v4/v7 покриті під інтерпретатором. |
| `ulid.vr` | **partial** | [core-tests/base/ulid](https://github.com/verum-lang/verum/tree/main/core-tests/base/ulid) і [core-tests/id/protocols](https://github.com/verum-lang/verum/tree/main/core-tests/id/protocols) — інтерпретатор охоплює генерацію, форматування, розбір, `nil`/`from_bytes`/`to_bytes` та `Clone`/`Eq`/`Ord`/`Display`/`Debug`; нативний паритет AOT для аргументів фіксованих масивів залишається на відстеженні. |
| `nanoid.vr` | **partial** | [core-tests/base/nanoid](https://github.com/verum-lang/verum/tree/main/core-tests/base/nanoid) — покриває типовий URL-безпечний алфавіт, власну довжину та валідацію алфавіту UTF-8. |
| `snowflake.vr` | **partial** | [core-tests/base/snowflake](https://github.com/verum-lang/verum/tree/main/core-tests/base/snowflake) — модульні, властивісні, інтеграційні та регресійні набори покривають валідацію `Snowflake.new`, константи розмітки, `SnowflakeError`, тотожність parse/build і аксесори `SnowflakeParts`. |

## Див. також {#see-also}

- [`core.random`](/uk/docs/stdlib/random) — байти CSPRNG ОС (`secure`) проти відтворюваних ГПВЧ (`deterministic`).
- [`core.hash`](/uk/docs/stdlib/hash) — криптографічне та швидке гешування для адресації за вмістом.
- [`core.mac`](/uk/docs/stdlib/mac) — ключові коди автентифікації повідомлень.
- [`core.time`](/uk/docs/stdlib/time) — системний час `SystemTime` та монотонний `Instant`.
