---
sidebar_position: 10
title: id — унікальні ідентифікатори
description: UUID, ULID, NanoID та Snowflake. Це не примітиви мови — вони читають годинник і черпають ентропію.
locale: "uk"
canonicalId: "stdlib/id"
canonicalSha256: "db0576f53a03454f"
slug: "/uk/docs/stdlib/id"
---

# `core.id` — унікальні ідентифікатори {#core-id-unique-identifiers}

Генератори ідентифікаторів, які не повинні створювати колізій.

Вони розміщувалися в `core/base/`, доки правило кілець стандартної бібліотеки не виявило наслідок: `base` — це кільце 0, власний словник мови, а ці модулі підключають `core.time.system_time` (кільце 2). `core.base.snowflake` фактично стверджував, що ідентифікатор Snowflake є примітивом МОВИ нарівні з `Maybe` і `Result`. Це не так — це часова мітка, ідентифікатор машини та порядковий номер.

| модуль | структура |
|---|---|
| `core.id.uuid` | UUID за RFC 9562 |
| `core.id.ulid` | лексикографічно сортовані, із префіксом часової мітки (Crockford base32) |
| `core.id.nanoid` | короткі, URL-безпечні, лише ентропія — 21 символ, 126 бітів |
| `core.id.snowflake` | 64-бітні: часова мітка + машина + послідовність |

## Алфавіти NanoID {#nanoid-alphabets}

`generate_with_alphabet(alphabet, n)` приймає зріз байтів UTF-8, що містить до 256 символів. Кожен вибраний символ — це один цілий скаляр Unicode. Для алфавіту `é` і запитаної довжини 4 результатом буде `éééé`. Некоректний або завеликий алфавіт спричиняє паніку ще до того, як генератор запросить ентропію. Порожній алфавіт або недодатна запитана довжина повертають порожній текст.

## Текстовий формат ULID {#ulid-text-format}

`Ulid.parse` і `parse` читають однакові 26 цифр у кодуванні Crockford Base32. Обидві функції приймають малі літери, а також псевдоніми `I` й `L` для `1` та `O` для `0`. Перша цифра повинна декодуватися у значення від 0 до 7. Більше значення повертає `UlidError.Overflow`. Форматер виводить великі літери/цифри: спочатку часову мітку, а за нею всі десять байтів ентропії в мережевому порядку. [Специфікація ULID](https://github.com/ulid/spec#overflow-errors-when-parsing-base32-strings)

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

`Uuid` реалізує `Clone`, `Eq` та `Ord`. Порівняння перевіряє 16 байтів у мережевому порядку лексикографічно. Наприклад, `7fffffff-ffff-ffff-ffff-ffffffffffff` стоїть перед `80000000-0000-0000-0000-000000000000`. Такий самий порядок застосовується, коли UUID ідентифікують джерела в наборі MySQL GTID.

## Ідентифікатор — це не секрет {#an-identifier-is-not-a-secret}

Усі чотири генератори черпають ентропію з [`core.random.secure`](/uk/docs/stdlib/random), тому ентропія є криптографічно стійкою. Це властивість ГЕНЕРАТОРА, а не формату: `ulid` і `snowflake` за задумом вбудовують часову мітку й розкривають час створення кожному, хто має такий ідентифікатор. Якщо потрібне значення, яке спостерігач не зможе співвіднести з часом, `nanoid` не несе жодної структури — або ж згенеруйте байти самостійно.

Жоден із них не є гешем. Для адресації за вмістом див. [`core.hash.crypto`](/uk/docs/stdlib/hash); для тегу з ключем див. [`core.mac`](/uk/docs/stdlib/mac).

## Стан за модулями {#per-module-status}

| файл | стан | деталі |
|---|---|---|
| `uuid.vr`            | **partial** | [core-tests/base/uuid](https://github.com/verum-lang/verum/tree/main/core-tests/base/uuid) — `Uuid.parse` та `Uuid.from_bytes` є стабільними. |
| `ulid.vr` | **partial** | `Ulid.new()`, `Ulid.now()` і `generate()` читають системний годинник і десять байтів ентропії операційної системи. Помилка отримання ентропії зупиняє генерацію. Інтерпретатор підтримує генерацію, форматування, розбір і явне конструювання з частин. Нативна компіляція аргументу фіксованого масиву в `Ulid.from_parts` потребує підтримки зберігання його аргументу. [Тести відповідності ULID](https://github.com/verum-lang/verum/tree/main/core-tests/base/ulid) |
| `nanoid.vr` | **partial** | [Тести NanoID](https://github.com/verum-lang/verum/tree/main/core-tests/base/nanoid) покривають стандартний URL-безпечний алфавіт і довжину. Генератор із власним алфавітом перевіряє UTF-8-алфавіт і вибирає по одному символу на кожну позицію виводу. |
| `snowflake.vr`       | **partial** | [core-tests/base/snowflake](https://github.com/verum-lang/verum/tree/main/core-tests/base/snowflake) — модульні, властивісні (property), інтеграційні та регресійні набори тестів проходять в інтерпретаторі. Поверхня даних повністю покрита: валідація `Snowflake.new`, константи розмітки, варіанти `SnowflakeError` та їхня рівність, тотожність розбору й побудови, конструювання `SnowflakeParts` та аксесори. |
