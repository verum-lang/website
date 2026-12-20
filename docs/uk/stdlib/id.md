---
sidebar_position: 10
title: "id — унікальні ідентифікатори"
description: "UUID, ULID, NanoID і Snowflake. Це не примітиви мови — вони зчитують годинник і черпають ентропію."
status: partial
locale: "uk"
canonicalId: "stdlib/id"
canonicalSha256: "6ec048fdc6e4c68d"
slug: "/uk/docs/stdlib/id"
---

# `core.id` — унікальні ідентифікатори {#core-id-unique-identifiers}

Генератори для ідентифікаторів, які не повинні перетинатися.

Вони жили в `core/base/`, доки правило кілець стандартної бібліотеки не виявило наслідок: `base` — це кільце 0, власний словник мови, а ці модулі підключають через `mount` модуль `core.time.system_time` (кільце 2). `core.base.snowflake` фактично стверджував, що ідентифікатор Snowflake є примітивом МОВИ, поруч із `Maybe` та `Result`. Це не так — це позначка часу, ідентифікатор машини та порядковий номер.

| модуль | форма |
|---|---|
| `core.id.uuid` | UUID стандарту RFC 9562 |
| `core.id.ulid` | лексикографічно сортовані, із префіксом часу (Crockford base32) |
| `core.id.nanoid` | короткі, URL-безпечні, лише ентропія — 21 символ, 126 бітів |
| `core.id.snowflake` | 64-бітні: час + машина + послідовність |

## Алфавіти NanoID {#nanoid-alphabets}

`generate_with_alphabet(alphabet, n)` приймає зріз байтів UTF-8, що містить до 256 символів. Кожен вибраний символ — це один цілий скаляр Unicode. З алфавітом `é` та запитаною довжиною чотири результат дорівнює `éééé`. Некоректний або надто великий алфавіт спричиняє паніку ще до того, як генератор звернеться по ентропію. Порожній алфавіт або недодатна запитана довжина повертають порожній текст.

## Текстовий формат ULID {#ulid-text-format}

`Ulid.parse` і `parse` читають ті самі 26 цифр Crockford Base32. Обидва приймають ввід у нижньому регістрі та псевдоніми I і L для 1 і O для 0. Перша цифра повинна декодуватися в значення від 0 до 7. Більше значення повертає `UlidError.Overflow`. Форматувальник виводить цифри у верхньому регістрі: спочатку позначку часу, а за нею всі десять байтів ентропії в мережевому порядку. [Специфікація ULID](https://github.com/ulid/spec#overflow-errors-when-parsing-base32-strings)

```verum
mount core.id.ulid.{Ulid, UlidError};

fn main() {
    let value = Ulid.parse(&"014d2pf2db20s58xmrqbefw492").unwrap();
    assert(value.timestamp_ms() == 0x0123456789ab);
    assert(value.to_text().eq("014D2PF2DB20S58XMRQBEFW492"));
    assert(Ulid.parse(&"80000000000000000000000000") is Result.Err(UlidError.Overflow));
}
```

## Упорядкування UUID {#uuid-ordering}

`Uuid` реалізує `Clone`, `Eq` і `Ord`. Порівняння розглядає 16 байтів у мережевому порядку лексикографічно. Наприклад, `7fffffff-ffff-ffff-ffff-ffffffffffff` впорядковується перед `80000000-0000-0000-0000-000000000000`. Такий самий порядок діє, коли UUID ідентифікують джерела в наборі MySQL GTID.

## Декодування Snowflake {#snowflake-decoding}

`parse(id, epoch_ms)` декодує 64-бітний ідентифікатор Snowflake у значення `SnowflakeParts`, поля якого є приватними. Викликаючий код зчитує декодовані компоненти через публічні аксесори лише для читання `parts.timestamp_ms()`, `parts.worker_id()` і `parts.sequence()`; пряме читання або зміна полів не проходять перевірку видимості (`E202`). `SnowflakeParts` реалізує `PartialEq`, `Eq` і `Debug`.

```verum
mount core.id.snowflake.{Snowflake, parse, DEFAULT_EPOCH_MS};

fn main() {
    let mut generator = Snowflake.using_default_epoch(7_u64).unwrap();
    let id = generator.next_id().unwrap();
    let parts = parse(id, DEFAULT_EPOCH_MS);
    let again = parse(id, DEFAULT_EPOCH_MS);

    assert(parts.timestamp_ms() >= DEFAULT_EPOCH_MS);
    assert(parts.worker_id() == 7_u64);
    assert(parts.sequence() == 0_u64);
    assert(parts == again);
}
```

## Ідентифікатор — не секрет {#an-identifier-is-not-a-secret}

Усі чотири модулі черпають ентропію з [`core.random.secure`](/uk/docs/stdlib/random), тож ентропія надійна. Це властивість ГЕНЕРАТОРА, а не формату: `ulid` і `snowflake` за конструкцією вбудовують позначку часу й розкривають час створення кожному, хто має ідентифікатор. Якщо вам потрібне значення, яке спостерігач не зможе співвіднести, `nanoid` не несе жодної структури — або згенеруйте байти самостійно.

Жоден із цих форматів не є гешем. Для адресації за вмістом див. [`core.hash.crypto`](/uk/docs/stdlib/hash); для тегу з ключем див. [`core.mac`](/uk/docs/stdlib/mac).

## Стан по модулях {#per-module-status}

| файл | стан | подробиці |
|---|---|---|
| `uuid.vr` | **partial** | [core-tests/base/uuid](https://github.com/verum-lang/verum/tree/main/core-tests/base/uuid) — `Uuid.parse` і `Uuid.from_bytes` стабільні. |
| `ulid.vr` | **partial** | `Ulid.new()`, `Ulid.now()` і `generate()` зчитують системний годинник і десять байтів ентропії операційної системи. Помилка отримання ентропії зупиняє генерацію. Інтерпретатор підтримує генерацію, форматування, розбір та явне конструювання з частин. Нативна компіляція аргументу фіксованого масиву в `Ulid.from_parts` потребує підтримки зберігання його аргументу. [Тести відповідності ULID](https://github.com/verum-lang/verum/tree/main/core-tests/base/ulid) |
| `nanoid.vr` | **partial** | [Тести NanoID](https://github.com/verum-lang/verum/tree/main/core-tests/base/nanoid) охоплюють типовий URL-безпечний алфавіт і довжину. Користувацький генератор перевіряє свій UTF-8-алфавіт і вибирає по одному символу на кожну вихідну позицію. |
| `snowflake.vr` | **partial** | [core-tests/base/snowflake](https://github.com/verum-lang/verum/tree/main/core-tests/base/snowflake) — модульні, властивісні, інтеграційні та регресійні набори тестів проходять як в інтерпретаторі, так і під час нативної AOT-компіляції. Охоплена поведінка включає валідацію `Snowflake.new`, константи компонування, варіанти `SnowflakeError` та їхню рівність, тотожність розбору-та-побудови, а також аксесори лише для читання й рівність `SnowflakeParts`. |
