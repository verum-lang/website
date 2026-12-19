---
sidebar_position: 11
title: configuration
description: "Универсальная подсистема конфигурации — разбор, сериализация, валидация, преобразование, слияние и интерполяция для разных форматов (TOML / YAML / JSON / INI / env)."
status: regression-only
locale: "ru"
canonicalId: "stdlib/configuration"
canonicalSha256: "e4996773e2ccfa4c"
slug: "/ru/docs/stdlib/configuration"
---

# `core.configuration` — Универсальная подсистема конфигурации {#core-configuration-universal-configuration-subsystem}

Единый программный интерфейс для разбора, сериализации, валидации,
преобразования, слияния и интерполяции конфигурации в любом поддерживаемом
формате.

## Обзор архитектуры {#architecture-summary}

```
┌──────────────────────────────────────────────────────────┐
│ Уровень 4 — этот модуль: Configuration<T>::load*         │
├──────────────────────────────────────────────────────────┤
│ Уровень 3 — schema, path, merge, env, convert            │
├──────────────────────────────────────────────────────────┤
│ Уровень 2 — протокол форматов + реестр, error            │
├──────────────────────────────────────────────────────────┤
│ Уровень 1 — адаптеры форматов (TOML и JSON)              │
├──────────────────────────────────────────────────────────┤
│ Уровень 0 — значение (АТД ConfigValue — категориальный хаб)│
└──────────────────────────────────────────────────────────┘
```

**Категориальная позиция**: этот модуль представляет собой **категорию среза
(slice category)** над `ConfigValue`, объектами которой являются типизированные
записи `T`, а морфизмами — адаптеры загрузки и сохранения, сохраняющие
уточнения. Тип `Configuration<T>` является универсальным замыканием: любой
тип `T`, поддерживающий `@derive(ConfigSchema)`, автоматически допускает
загрузку и сохранение во всех зарегистрированных форматах с единой формой
точки вызова.

## Структура модуля {#layout}

| Файл | Содержимое |
|---|---|
| `mod.vr` | реэкспорты + пользовательский API `Configuration<T>::load*` |
| `value.vr` | АТД `ConfigValue` — категориальный хаб для всех форматов |
| `format.vr` | `ConfigFormat`, параметры, возможности и реестр форматов |
| `convert.vr` | преобразование `ConfigValue ↔ типы Verum` |
| `error.vr` | таксономия `ConfigError` |
| `toml.vr` | парсер, генератор и адаптер конфигурации TOML |
| `json.vr` | адаптер JSON, построенный на базе `core.encoding.json` |

## `ConfigValue` — категориальный хаб {#configvalue-the-categorical-hub}

```verum
// Каждый вариант имеет префикс `Config`, всего их четырнадцать: четыре формы
// даты/времени TOML представлены отдельными ветвями, а байты, длительности и
// тегированная обёртка являются частью модели.
public type ConfigValue is
      ConfigNull
    | ConfigBool(Bool)
    | ConfigInt(Int)
    | ConfigFloat(Float)
    | ConfigString(Text)
    | ConfigBytes(List<Byte>)
    | ConfigOffsetDateTime(Rfc3339Time)
    | ConfigLocalDateTime(Rfc3339Time)
    | ConfigLocalDate(Rfc3339Time)
    | ConfigLocalTime(Rfc3339Time)
    | ConfigDuration(Duration)
    | ConfigArray(List<ConfigValue>)
    | ConfigTable(Map<Text, ConfigValue>)
    | ConfigTagged(Text, Heap<ConfigValue>);
```

Реестр форматов хранит каждый зарегистрированный адаптер. `get_format` ищет
зарегистрированный идентификатор и возвращает дескриптор того же адаптера.
Определение по пути и MIME-типу выполняется без учёта регистра, а адаптеры
вызываются после освобождения блокировки чтения реестра. Отсутствующий
идентификатор, расширение или MIME-тип возвращает `Maybe.None`. Повторная
регистрация одного и того же идентификатора возвращает ошибку.

В текущей реализации интерпретатор сообщает об ошибке при уничтожении
последнего разделяемого владельца зарегистрированного `dyn ConfigFormat` после
успешного поиска и вызова адаптера.

Адаптеры разбирают исходный текст в `ConfigValue` и сериализуют поддерживаемые
значения обратно в текст. Вызывающая сторона может передать значение,
полученное от одного адаптера, другому адаптеру.

## Протокол форматов и параметры {#format-protocol-and-options}

`ConfigFormat` идентифицирует адаптер через `format_id()`, `display_name()`,
`extensions()` и `mime_types()`. Методы `parse` и `stringify` преобразуют
между текстом и `ConfigValue`. Соответствующие методы `parse_with_options`
и `stringify_with_options` принимают аргумент `&ConfigFormatOptions`.

Поле `ConfigFormatOptions.payload` имеет публичный тип `ConfigValue`.
`empty_options()` конструирует пустую таблицу. Адаптеры, принимающие только
это значение по умолчанию, вызывают `options.require_empty(format_id)`. Непустая
таблица или любое другое значение возвращает `ConfigErrorKind.UnsupportedFeature`
с данным идентификатором формата, нулевыми координатами в исходнике и
`Maybe.None` в качестве пути.

`capabilities()` возвращает `FormatCapabilities` с публичными полями, которые
вызывающая сторона может проверить до преобразования. `default_capabilities()`
устанавливает `has_null`, `has_heterogeneous_arrays` и `single_root` в `true`.
Сохранение комментариев, байты, даты/время со смещением и локальные,
длительности, ссылки и сохранение порядка ключей по умолчанию равны `false`.
Каждый адаптер указывает те возможности, которые поддерживает его кодек.

Адаптер TOML сообщает `has_heterogeneous_arrays` как `true`. Например,
`parse_table` считывает `items = [1, true, "two"]` как целое число, логическое
значение и строку в указанном порядке. Таблицы TOML используют `Map`, поэтому
`preserves_key_order` равен `false`.

Генератор TOML выводит имена таблиц и ключей в отсортированном порядке и
сохраняет порядок элементов массивов, включая массивы таблиц.

Адаптер JSON сохраняет целые числа, числа с плавающей запятой, строки,
логические значения, `null`, массивы и объекты. Его генератор возвращает
`InvalidNumber` для нечисловых / бесконечных значений с плавающей запятой и
`UnsupportedFeature` для таких значений, как байты, даты и длительности.
Некорректный документ несёт номер строки, номер столбца и байтовое смещение
парсера JSON.

Для межформатного преобразования `convert_value_to_text` применяет
объявленные возможности целевого формата. При `LossPolicy.AcceptWithWarnings`
байтовое значение, предназначенное для JSON, преобразуется в строку в
стандартном алфавите Base64 с дополнением. Возвращаемый `ConvertedDocument`
предоставляет поля `text` и `warnings`. Каждое предупреждение указывает
исходную возможность `feature`, её целевое представление `coerced_to` и
путь `path` в исходном документе. Используйте `LossPolicy.Reject`, чтобы
вернуть ошибку преобразования, если целевой формат не может представить
значение напрямую.

## Типизированная `Configuration<T>` {#typed-configuration}

```verum
public type Configuration<T> is { value: T };

public fn load_str<T: ConfigSchema>(
    source: &Text,
    format: &Text,
) -> Result<Configuration<T>, ConfigError>;

public fn load_file<T: ConfigSchema>(
    path: &Text,
) -> Result<Configuration<T>, ConfigError>;  // формат определяется по расширению

public fn save_str<T: ConfigSchema>(
    config: &Configuration<T>,
    format: &Text,
) -> Result<Text, ConfigError>;

public fn save_file<T: ConfigSchema>(
    config: &Configuration<T>,
    path: &Text,
) -> Result<(), ConfigError>;
```

`@derive(ConfigSchema)` на любом типе-записи генерирует преобразование
`ConfigValue ↔ T`. Типы-уточнения сохраняются при полном цикле преобразования:
`port: Int { > 0 && < 65536 }` отклоняет значения вне диапазона на этапе
загрузки со структурированной ошибкой `ConfigError`, у которой `kind` равен
`ConfigErrorKind.RefinementViolation`, поле `path` содержит путь к полю, а
`message` — человекочитаемую причину.

## Таксономия ошибок {#error-taxonomy}

`ConfigError` содержит формат, сообщивший об ошибке, структурированный вид
ошибки и сообщение. Вызывающая сторона может читать каждое поле напрямую.
Для ошибки, локализованной в исходном тексте, `line` и `column` начинаются с
единицы. Столбец отсчитывается в байтах UTF-8 от начала строки. `byte_offset`
отсчитывает байты от начала документа, начиная с нуля.

```verum
public type ConfigError is {
    public format_id: FormatId,
    public kind: ConfigErrorKind,
    public line: Int,
    public column: Int,
    public byte_offset: Int,
    public message: Text,
    public path: Maybe<Text>,
};
```

`config_err` конструирует ошибку с `path`, установленным в `Maybe.None`.
`with_path(error, path)` возвращает ошибку с указанным путём в документе,
сохраняя формат, вид, позицию в исходнике и сообщение. Используйте
`format_id_json()` для диагностик из JSON. `core.configuration.json.from_json_error`
переводит диагностику парсера в таксономию конфигурации, сохраняя
сообщённые координаты и сообщение.

`FormatId` принимает 1–32 байта ASCII: первым должна быть строчная буква
`a`–`z`, остальные символы могут быть строчными буквами, цифрами, `_` или `-`.
Это уточнённый `Text` с явными реализациями `PartialEq`, `Eq`, `Hash` и
`Debug`. Сравнение и хеширование обращаются к лежащему в основе тексту через
заимствования только для чтения. Равные идентификаторы имеют тот же хеш, что
и их текстовый носитель. Отладочное форматирование использует форматер текста
для заключения идентификатора в кавычки и экранирования.

`kind` определяет конкретный сбой.

| Группа | Варианты |
|---|---|
| Синтаксические | `UnexpectedEof` `UnexpectedChar` `InvalidEscape` `InvalidNumber` `InvalidUnicode` `InvalidDateTime` `InvalidDuration` `InvalidIndent` `InvalidEncoding` `TrailingGarbage` |
| Структурные | `EmptyKey` `DuplicateKey` `KeyAfterValue` `RedefineSuperTable` `TypeMismatchInArray` `UnclosedBlock` |
| Ограничения | `DepthLimit` `StringTooLong` `TableTooLarge` `ArrayTooLarge` `TotalSizeExceeded` |
| Типизированный загрузчик | `SchemaViolation` `RefinementViolation` `UnknownField` `ValueOutOfRange` |
| Ссылки | `InvalidReference` `CircularReference` |
| Преобразование | `LossyConversion` `UnsupportedFeature` |
| Ввод-вывод | `IoFileNotFound` `IoPermissionDenied` `IoOther` |

## Слияние и интерполяция {#merge-interpolation}

```verum
public fn merge(base: ConfigValue, overlay: ConfigValue) -> ConfigValue;
public fn interpolate(value: &mut ConfigValue, env: &Map<Text, Text>)
    -> Result<(), ConfigError>;
```

Слияние является глубоко рекурсивным: ключи `Table` объединяются рекурсивно,
наложения `Array` заменяют исходный массив, у скаляров побеждает наложение.
Интерполяция раскрывает синтаксис `${ENV_VAR}` / `${ENV_VAR:-default}` по
переданному отображению переменных окружения.

## Статус {#status}

| Файл | Статус |
|---|---|
| `mod.vr` | **без документации** — полный интерфейс загрузки/сохранения — набора тестов соответствия пока нет |
| `value.vr` | Четырнадцать вариантов значения — [core-tests/configuration/value](https://github.com/verum-lang/verum/tree/main/core-tests/configuration/value) |
| `format.vr` | Поля параметров и возможностей имеют исполняемое покрытие. Время жизни и инициализация реестра остаются на этапе валидации. [Тесты форматов](https://github.com/verum-lang/verum/tree/main/core-tests/configuration/format) |
| `convert.vr` | **не проверено** — ConfigValue ↔ T (вкл. сохранение уточнений) — [core-tests/configuration/convert](https://github.com/verum-lang/verum/tree/main/core-tests/configuration/convert) |
| `error.vr` | **только регрессионные тесты** — полная таксономия — [core-tests/configuration/error](https://github.com/verum-lang/verum/tree/main/core-tests/configuration/error) |
| `toml.vr` | Вложенные таблицы, массивы таблиц, упорядоченная запись, типизированные ошибки и полные циклы преобразования. [Тесты TOML](https://github.com/verum-lang/verum/tree/main/core-tests/configuration/toml) |
| `json.vr` | Полные циклы для вложенных объектов, идентификатор, координаты ошибок и обработка неподдерживаемых параметров. [Тесты JSON](https://github.com/verum-lang/verum/tree/main/core-tests/configuration/json) |

## Пример композиции {#composition-example}

Эта функция преобразует документ TOML, содержащий совместимые с JSON значения.
Например, `answer = 42` даёт `{"answer":42}`. Вызывающая сторона получает
ошибку разбора или сериализации, если какая-либо из операций завершится
неудачей.

```verum
mount core.configuration.error.ConfigError;
mount core.configuration.format.ConfigFormat;
mount core.configuration.json.json_format;
mount core.configuration.toml.toml_format;

fn toml_to_json(source: &Text) -> Result<Text, ConfigError> {
    let value = toml_format().parse(source)?;
    json_format().stringify(&value)
}
```

Используйте `core.base.env.vars()` для чтения снимка окружения процесса.
Каждая итерация возвращает пару `(Text, Text)`, содержащую имя и значение.

```verum
mount core.base.env.{vars};

for (key, value) in vars() {
    // встройте в собственное наложение так, как требует ваша стратегия слияния
}
```

Готового моста `configuration.from_env::<T>()` от этого итератора к
типизированному наложению нет, равно как и обёртки `Configuration<T>::load*`,
объединяющей путь, разбор и слияние в один вызов. Код приложения сам
собирает наложения по умолчанию, из файла и из окружения из этих примитивов.

Категориальная основа (срез над `ConfigValue`) гарантирует, что такие
композиции ассоциативны и сохраняют единичный элемент — результат слияния
значений по умолчанию + пользовательского конфига + окружения не зависит
от группировки.
