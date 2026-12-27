---
title: Разбор и валидация JSON
description: Разбор текста во время выполнения в JsonValue, проверка прикладных полей и формирование JSON-вывода.
locale: "ru"
canonicalId: "cookbook/json"
canonicalSha256: "bfc9486a0adf8294"
slug: "/ru/docs/cookbook/json"
---

# Разбор и валидация JSON {#parse-and-validate-json}

Модуль `core.encoding.json` разбирает текст во время выполнения в `JsonValue` — явное дерево
из `null`, булевых значений, чисел, строк, массивов и объектов. Декодируйте это дерево
в записи вашего приложения, проверяя нужные вам поля.

`parse` и `parse_strict` не являются обобщёнными десериализаторами. Ни одна из этих функций не принимает
параметр типа и не возвращает вашу запись на основании аннотации типа. Протоколы
`Serialize` и `Deserialize` описывают отдельный интерфейс сериализации; их
выведение (`@derive`) не превращает `json.parse(&text)` в преобразование записи.

## Быстрый старт {#quick-start}

Выполните строгий разбор JSON с ограничением размера в байтах, проверьте
обратную сериализацию через `stringify` и убедитесь, что повторяющиеся ключи
объекта отклоняются:

```verum
mount core.encoding.json.{parse_strict, stringify};

fn main() {
    let raw = "{\"host\": \"127.0.0.1\", \"port\": 8080}";
    let parsed = parse_strict(&raw, 64 * 1024).unwrap();
    let compact = stringify(&parsed);
    assert(compact.contains(&"8080"));

    // Duplicate keys are rejected by parse_strict
    let dup = "{\"k\": 1, \"k\": 2}";
    assert(parse_strict(&dup, 64 * 1024).is_err());
    print(f"json ok: {compact}");
}
```

## Разбор документа {#parse-a-document}

Используйте `parse_strict`, когда контракт входных данных требует ограничения размера документа
и отклонения повторяющихся ключей в объекте:

```verum
mount core.encoding.json.{JsonError, parse_strict, stringify};

fn compact_json(source: &Text) -> Result<Text, JsonError> {
    let value = parse_strict(source, 64 * 1024)?;
    Result.Ok(stringify(&value))
}
```

Ограничение отсчитывает полный исходный текст в UTF-8 в байтах, включая пробельные символы
и управляющие последовательности экранирования. Парсер отклоняет слишком большой документ ещё до
создания JSON-строк и контейнеров. Это не ограничивает выделения памяти,
выполненные слоем ввода до передачи `Text`.

Поиск дубликатов сравнивает декодированные ключи внутри каждого объекта. Например,
`{"name": 1, "\u006eame": 2}` отклоняется; одинаковый ключ в двух соседних объектах
допускается. Вложенные объекты также проверяются. Обе точки входа для разбора целого документа
отклоняют лишнее содержимое в конце, комментарии и висячие запятые.

Точка входа для совместимости `parse(source: &Text)` не имеет задаваемого вызывающим кодом
ограничения по байтам документа и сохраняет последнее значение для повторяющегося ключа. `decode`
ведёт себя так же. Все эти точки входа сохраняют встроенные ограничения реализации на
глубину вложенности, длину строк и размер коллекций.

Для ограниченного байтового ввода, поступающего как `&[Byte]`, используйте
`decode_bytes_strict(bytes, max_bytes)` — эта функция отклоняет некорректный UTF-8 на его
исходной байтовой позиции, соблюдает ограничение `max_bytes` и запрещает повторяющиеся
декодированные ключи объектов. Вы также можете проверить UTF-8 заранее с помощью
`Text.from_utf8(bytes)` перед вызовом `parse_strict`. Напротив, `decode_bytes` использует
преобразование UTF-8 с заменой (lossy) и парсер совместимости.

## Явное декодирование типизированной записи {#decode-a-typed-record-explicitly}

Следующий декодер требует, чтобы `host` был строкой, а `port` —
целым числом от 1 до 65535 включительно. Он отделяет синтаксические ошибки от ошибок
схемы. Дополнительные поля объекта в этом примере игнорируются; добавьте проверку
разрешённых ключей, если ваш контракт входных данных их запрещает.

```verum
mount core.encoding.json.{JsonError, parse_strict};

type ServerConfig is {
    host: Text,
    port: Int,
};

type ConfigError is Syntax(JsonError) | Schema(Text);

fn parse_config(source: &Text) -> Result<ServerConfig, ConfigError> {
    let value = match parse_strict(source, 64 * 1024) {
        Result.Ok(value) => value,
        Result.Err(error) => return Result.Err(ConfigError.Syntax(error)),
    };
    let fields = match value.as_object() {
        Maybe.Some(fields) => fields,
        Maybe.None => return Result.Err(ConfigError.Schema("expected an object")),
    };
    let host = match fields.get("host") {
        Maybe.Some(item) => match item.as_string() {
            Maybe.Some(text) => text,
            Maybe.None => return Result.Err(ConfigError.Schema("host must be a string")),
        },
        Maybe.None => return Result.Err(ConfigError.Schema("host is required")),
    };
    let port = match fields.get("port") {
        Maybe.Some(item) => match item.as_int() {
            Maybe.Some(number) => number,
            Maybe.None => return Result.Err(ConfigError.Schema("port must be an integer")),
        },
        Maybe.None => return Result.Err(ConfigError.Schema("port is required")),
    };
    if port < 1 || port > 65535 {
        return Result.Err(ConfigError.Schema("port must be between 1 and 65535"));
    }
    Result.Ok(ServerConfig { host: host, port: port })
}
```

Например, `{"host":"localhost","port":8080}` имеет ожидаемую структуру.
`{"host":"localhost","port":"8080"}` не проходит проверку целого числа, а отсутствующий
`port` порождает другую ошибку схемы. Проверка диапазона принадлежит функции
`parse_config`; парсер JSON ничего не знает о правилах портов в приложении.

Выбирайте значения по умолчанию, переименованные ключи, вложенные записи и обработку неизвестных полей в
своём декодере. Сам по себе успешный разбор JSON не задаёт ни одну из этих политик.

## Чтение динамических значений {#read-dynamic-values}

Оставляйте значение в виде `JsonValue`, если его структура определяется во время выполнения.
Методы доступа возвращают `Maybe` (а `is_null()` возвращает `Bool`), позволяя явно обрабатывать
отсутствующие или несоответствующие по типу значения:

| Метод доступа | Результат |
|---|---|
| `is_null()` | `Bool` |
| `as_bool()` | `Maybe<Bool>` |
| `as_int()` | `Maybe<Int>`; только целочисленный вариант |
| `as_float()` | `Maybe<Float>`; также преобразует целочисленный вариант |
| `as_string()` | `Maybe<Text>`; клонирует строковое содержимое |
| `as_array()` | `Maybe<&List<JsonValue>>` |
| `as_object()` | `Maybe<&Map<Text, JsonValue>>` |

Также экспортируются изменяемые методы доступа `as_array_mut()` и `as_object_mut()`, а также
псевдоним `JsonMap` для `Map<Text, JsonValue>`.

`core.base.data.parse_json(input: Text)` — отдельный парсер, возвращающий
`Result<Data, DataError>`. У `Data` и `JsonValue` разные варианты и
методы доступа. Парсер JSON не предоставляет преобразование записи `Data.try_into<User>()`;
используйте описанное выше явное декодирование или отдельно
реализованный десериализатор.

## Построение JSON-вывода {#build-json-output}

Сконструируйте `JsonValue` и передайте его в `stringify`, `encode` (псевдоним для `stringify`)
или `stringify_pretty`. Продолжая пример с `ServerConfig` выше:

```verum
mount core.collections.Map;
mount core.encoding.json.{JsonValue, json_int, json_string, json_object, stringify};

fn config_json(config: &ServerConfig) -> Text {
    let mut fields: Map<Text, JsonValue> = Map.new();
    fields.insert("host", json_string(config.host.clone()));
    fields.insert("port", json_int(config.port));
    let value = json_object(fields);
    stringify(&value)
}
```

Конструкторы `json_null`, `json_bool`, `json_int`, `json_float`, `json_string`,
`json_array` и `json_object` оборачивают соответствующие варианты значения.
`json_number` — другое имя конструктора для чисел с плавающей точкой.

Оба сериализатора возвращают готовый `Text`. Форматированный вывод (pretty printing) использует фиксированный
отступ в два пробела; параметров для приёмника-писателя (writer-sink) или настроек форматирования
нет. Записывайте возвращённый текст через выбранный вами API ввода-вывода.

## Обработка ошибок парсера {#handle-parser-errors}

`JsonError` — это запись. Читайте её поля `line`, `column`, `byte_offset` и `message` для
диагностики или сопоставляйте `kind` для конкретной политики обработки. Номера строк и столбцов
начинаются с единицы (столбцы отсчитывают исходные байты), а `byte_offset` отсчитывается с нуля
от начала ввода.

```verum
mount core.encoding.json.parse_strict;

fn inspect_json(source: &Text) {
    match parse_strict(source, 64 * 1024) {
        Result.Ok(_) => print("valid JSON document"),
        Result.Err(error) =>
            eprint(f"bad JSON at {error.line}:{error.column}: {error.message}"),
    }
}
```

Строгий парсер добавляет следующие виды ошибок к общим синтаксическим ошибкам и ошибкам ограничений:

| Вид | Значение |
|---|---|
| `DuplicateKey` | Декодированный ключ объекта повторяется в том же объекте |
| `DocumentTooLarge` | Длина исходника в байтах превышает `max_bytes` |
| `InvalidLimit` | `max_bytes` отрицателен |

Пустой документ всё равно не проходит разбор. Нулевой байтовый предел не допускает ни одного непустого
JSON-документа. Ошибки схемы, такие как отсутствующее прикладное поле, обрабатываются
декодером, как `ConfigError.Schema` выше; они не являются вариантами `JsonErrorKind`.

## Обработка JSON Lines {#process-json-lines}

Разбор строит целое дерево значений. В этом модуле нет событийного парсера JSON или
потокового сериализатора. Для JSON Lines выделяйте и ограничивайте каждую
полную строку на слое ввода, а затем разбирайте по одной строке за раз:

```verum
mount core.encoding.json.{JsonValue, JsonError, parse_strict};

fn parse_line(line: &Text) -> Result<JsonValue, JsonError> {
    parse_strict(line, 16 * 1024)
}
```

Обрабатывайте пустые строки согласно формату вашего файла. Каждая принятая строка даёт
`JsonValue`; после этого применяйте ваш декодер записи. Построчный разбор
ограничивает документ, передаваемый парсеру, но читатель ввода также должен иметь собственное
ограничение длины строки.

`parse_value` принимает начальное значение, за которым следует дальнейший ввод. Его результат не
содержит счётчика потреблённых байтов или курсора, поэтому он не обеспечивает инкрементального разделения потока на фреймы.

## Детали представления {#representation-details}

- **Память:** разобранные строки владеют хранилищем `Text`; массивы и объекты владеют
  хранилищем `List` и `Map`. Не рассчитывайте на разбор без выделения памяти.
- **Числа:** `JsonInt` хранит `Int`; формы с десятичной точкой или экспонентой используют `JsonFloat`.
  Целочисленный токен за пределами диапазона `Int` переходит к представлению с плавающей точкой,
  что может приводить к потере точности. Проверяйте требования к точности чисел явно.
- **Вывод чисел с плавающей точкой:** в JSON нет значений `NaN` или бесконечности. Проверяйте
  конечность перед сериализацией; `stringify` возвращает `Text` без
  ошибочного результата для таких значений.
- **Порядок полей объекта:** сериализация следует порядку обхода карты (`Map`) и не
  сортирует ключи. Не используйте обычный вывод `stringify` в качестве канонического JSON для
  подписей.

Эти API времени выполнения определены в
[`core/encoding/json.vr`](https://github.com/verum-lang/verum/blob/main/core/encoding/json.vr).
[Тегированные литералы](/ru/docs/language/tagged-literals) используют отдельный путь в компиляторе;
их проверка не запускается при разборе `Text` во время выполнения.

## Смотрите также {#see-also}

- [Справочник по кодированию](/ru/docs/stdlib/encoding) — значения JSON, точки входа и
  другие форматы данных.
- [Базовая библиотека](/ru/docs/stdlib/base) — отдельные интерфейсы `Data`, `Serialize` и
  `Deserialize`.
- [Вспомогательные функции для текста](/ru/docs/stdlib/text) — работа с текстом и преобразование UTF-8.
