---
sidebar_position: 10
title: id — уникальные идентификаторы
description: UUID, ULID, NanoID и Snowflake. Не примитивы языка — они читают системные часы и запрашивают энтропию.
status: partial
locale: "ru"
canonicalId: "stdlib/id"
canonicalSha256: "6ec048fdc6e4c68d"
slug: "/ru/docs/stdlib/id"
---

# `core.id` — уникальные идентификаторы {#core-id-unique-identifiers}

Генераторы идентификаторов, которые не должны конфликтовать.

Они находились в `core/base/` до тех пор, пока закон колец стандартной библиотеки не показал следствие: `base` — это кольцо 0, собственный словарь языка, а эти модули импортируют `core.time.system_time` (кольцо 2). Модуль `core.base.snowflake` фактически утверждал, что идентификатор Snowflake является примитивом ЯЗЫКА наряду с `Maybe` и `Result`. Это не так — он состоит из временной метки, идентификатора машины и порядкового номера.

| модуль | структура |
|---|---|
| `core.id.uuid` | UUID по RFC 9562 |
| `core.id.ulid` | лексикографически сортируемый, с префиксом временной метки (Crockford base32) |
| `core.id.nanoid` | короткий, URL-безопасный, только энтропия — 21 символ, 126 бит |
| `core.id.snowflake` | 64-битный: временная метка + машина + последовательность |

## Алфавиты NanoID {#nanoid-alphabets}

`generate_with_alphabet(alphabet, n)` принимает срез байтов UTF-8 длиной до 256 символов. Каждый выбираемый символ представляет собой один целый скаляр Unicode. При алфавите `é` и запрошенной длине 4 результат будет `éééé`. Некорректный или слишком большой алфавит вызывает панику ещё до того, как генератор запросит энтропию. Пустой алфавит или неположительная запрошенная длина возвращают пустую строку.

## Текстовый формат ULID {#ulid-text-format}

`Ulid.parse` и `parse` считывают одни и те же 26 цифр в кодировке Crockford Base32. Обе функции принимают строчные буквы, а также псевдонимы I и L для 1 и O для 0. Первая цифра должна декодироваться в значение от 0 до 7. Большее значение возвращает `UlidError.Overflow`. Форматтер выводит заглавные цифры, где за временной меткой следуют все десять байтов энтропии в сетевом порядке. [Спецификация ULID](https://github.com/ulid/spec#overflow-errors-when-parsing-base32-strings)

```verum
mount core.id.ulid.{Ulid, UlidError};

fn main() {
    let value = Ulid.parse(&"014d2pf2db20s58xmrqbefw492").unwrap();
    assert(value.timestamp_ms() == 0x0123456789ab);
    assert(value.to_text().eq("014D2PF2DB20S58XMRQBEFW492"));
    assert(Ulid.parse(&"80000000000000000000000000") is Result.Err(UlidError.Overflow));
}
```

## Упорядочивание UUID {#uuid-ordering}

`Uuid` реализует `Clone`, `Eq` и `Ord`. Сравнение лексикографически проверяет 16 байтов в сетевом порядке. Например, `7fffffff-ffff-ffff-ffff-ffffffffffff` сортируется раньше `80000000-0000-0000-0000-000000000000`. Тот же порядок применяется, когда UUID идентифицируют источники в наборе MySQL GTID.

## Декодирование Snowflake {#snowflake-decoding}

`parse(id, epoch_ms)` декодирует 64-битный идентификатор Snowflake в значение `SnowflakeParts`, поля которого приватны. Вызывающий код считывает декодированные компоненты через публичные аксессоры только для чтения `parts.timestamp_ms()`, `parts.worker_id()` и `parts.sequence()`; прямое чтение или изменение полей отклоняется проверкой видимости (`E202`). `SnowflakeParts` реализует `PartialEq`, `Eq` и `Debug`.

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

## Идентификатор — это не секрет {#an-identifier-is-not-a-secret}

Все четыре генератора берут случайные данные из [`core.random.secure`](/ru/docs/stdlib/random), поэтому энтропия надёжна. Но это свойство ГЕНЕРАТОРА, а не формата: `ulid` и `snowflake` по своей конструкции встраивают временную метку и раскрывают время создания любому, кто владеет идентификатором. Если вам нужно значение, которое наблюдатель не сможет сопоставить, `nanoid` не несёт структуры — либо запрашивайте байты самостоятельно.

Ни один из этих идентификаторов не является хешем. Для адресации по содержимому используйте [`core.hash.crypto`](/ru/docs/stdlib/hash); для тегов с ключом — [`core.mac`](/ru/docs/stdlib/mac).

## Статус по модулям {#per-module-status}

| файл | статус | подробности |
|---|---|---|
| `uuid.vr` | **partial** | [core-tests/base/uuid](https://github.com/verum-lang/verum/tree/main/core-tests/base/uuid) — `Uuid.parse` и `Uuid.from_bytes` стабильны. |
| `ulid.vr` | **partial** | `Ulid.new()`, `Ulid.now()` и `generate()` читают системные часы и десять байтов энтропии операционной системы. Ошибка получения энтропии останавливает генерацию. Интерпретатор поддерживает генерацию, форматирование, разбор и явное конструирование из частей. Нативная компиляция аргумента фиксированного массива в `Ulid.from_parts` требует поддержки его хранения. [Тесты соответствия ULID](https://github.com/verum-lang/verum/tree/main/core-tests/base/ulid) |
| `nanoid.vr` | **partial** | [Тесты NanoID](https://github.com/verum-lang/verum/tree/main/core-tests/base/nanoid) покрывают URL-безопасный алфавит и длину по умолчанию. Пользовательский генератор проверяет UTF-8 алфавит и выбирает по одному символу на каждую позицию вывода. |
| `snowflake.vr` | **partial** | [core-tests/base/snowflake](https://github.com/verum-lang/verum/tree/main/core-tests/base/snowflake) — модульные, property-, интеграционные и регрессионные наборы тестов проходят как в интерпретаторе, так и при нативной AOT-компиляции. Покрытое поведение включает валидацию `Snowflake.new`, константы раскладки, варианты `SnowflakeError` и их равенство, тождество разбора и сборки, а также аксессоры только для чтения и равенство `SnowflakeParts`. |
