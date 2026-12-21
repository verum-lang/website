---
sidebar_position: 11
title: configuration
description: "Подсистема конфигурации, независимая от формата — модель ConfigValue, FormatRegistry, адаптеры TOML и JSON, межформатная конвертация с проверкой возможностей и таксономия ConfigError."
status: regression-only
locale: "ru"
canonicalId: "stdlib/configuration"
canonicalSha256: "3fe6590c9ca0398f"
slug: "/ru/docs/stdlib/configuration"
---

# `core.configuration` — Универсальная подсистема конфигурации {#core-configuration-universal-configuration-subsystem}

Единый интерфейс для разбора, сериализации и конвертации конфигурационных документов между зарегистрированными форматами через общее представление `ConfigValue`.

## Обзор архитектуры {#architecture-summary}

```text
┌───────────────────────────────────────────────────────────────────┐
│ Layer 3 — entry points: load_text, dump_text, convert, registry   │
├───────────────────────────────────────────────────────────────────┤
│ Layer 2 — format protocol + registry, conversion, error taxonomy  │
├───────────────────────────────────────────────────────────────────┤
│ Layer 1 — built-in format adapters (TOML and JSON)                │
├───────────────────────────────────────────────────────────────────┤
│ Layer 0 — value (ConfigValue ADT — universal hub)                 │
└───────────────────────────────────────────────────────────────────┘
```

Каждый формат конфигурации реализует `ConfigFormat`, преобразуя текст в `ConfigValue` и сериализуя `ConfigValue` обратно в текст. Конвертация между любыми двумя форматами строится через `ConfigValue` и проверяется по объявленным возможностям `FormatCapabilities` целевого формата.

## Структура {#layout}

| Файл | Содержимое |
|---|---|
| `mod.vr` | Реэкспорты, `builtin_registry`, `load_text`, `load_text_for_path`, `dump_text`, `convert` |
| `value.vr` | АТД `ConfigValue`, предикаты (`is_*`), методы доступа (`as_*`), `type_name`, вспомогательные конструкторы |
| `format.vr` | `ConfigFormat`, `ConfigFormatOptions`, `FormatCapabilities`, `FormatRegistry` |
| `convert.vr` | `LossPolicy`, `ConversionWarning`, `ConvertedDocument`, `convert_value_to_text`, `convert_text`, `validate_conversion` |
| `error.vr` | `FormatId`, `ConfigError`, `ConfigErrorKind`, `ConfigErrorCategory`, `config_err`, `with_path`, `category` |
| `toml.vr` | Парсер TOML 1.0 (`parse`, `parse_table`), сериализатор (`stringify`, `stringify_pretty`) и адаптер `TomlFormat` |
| `json.vr` | Адаптер JSON (`JsonFormat`) на базе `core.encoding.json` (`to_config_value`, `from_config_value`, `from_json_error`) |

## `ConfigValue` — категориальный узел {#configvalue-the-categorical-hub}

```verum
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

`core.configuration.value` также предоставляет предикаты типов (`is_null`, `is_bool`, `is_int`, `is_float`, `is_number`, `is_string`, `is_bytes`, `is_datetime`, `is_duration`, `is_array`, `is_table`, `is_tagged`), функции доступа, возвращающие `Maybe` (`as_bool`, `as_int`, `as_float`, `as_string`, `as_bytes`, `as_array`, `as_table`), `type_name` и сокращённые конструкторы (`null`, `bool_v`, `int_v`, `float_v`, `string_v`, `array_v`, `table_v`, `empty_table`, `empty_array`).

`FormatRegistry` хранит каждый зарегистрированный адаптер за `Shared<dyn ConfigFormat>`. `get_format` ищет зарегистрированный идентификатор и возвращает дескриптор того же адаптера. Определение по пути, расширению и MIME-типу (`detect_by_path`, `detect_by_extension`, `detect_by_mime`) выполняется без учёта регистра и вызывает адаптеры после освобождения блокировки чтения реестра. Отсутствующий идентификатор, расширение или MIME-тип даёт `Maybe.None`. Повторная регистрация того же идентификатора возвращает `Result.Err`.

В настоящее время интерпретатор сообщает об ошибке при уничтожении последнего разделяемого владельца зарегистрированного `dyn ConfigFormat` после успешного поиска и вызова адаптера.

Адаптеры разбирают исходный текст в `ConfigValue` и сериализуют поддерживаемые значения обратно в текст. Вызывающая сторона может передать значение, полученное от одного адаптера, другому.

## Протокол формата и опции {#format-protocol-and-options}

`ConfigFormat` расширяет `Send + Sync` и идентифицирует адаптер через `format_id()`, `display_name()`, `extensions()` и `mime_types()`. Методы `parse` и `stringify` преобразуют между текстом и `ConfigValue`. Соответствующие методы `parse_with_options` и `stringify_with_options` принимают аргумент `&ConfigFormatOptions`.

`ConfigFormatOptions.payload` — публичное поле типа `ConfigValue`. `empty_options()` создаёт пустую таблицу. Адаптеры, принимающие только это значение по умолчанию, вызывают `options.require_empty(format_id)`. Непустая таблица или любое другое значение возвращает `ConfigErrorKind.UnsupportedFeature` с данным идентификатором формата, нулевыми координатами в источнике и `Maybe.None` в качестве пути.

`capabilities()` возвращает `FormatCapabilities` с публичными полями, которые вызывающая сторона может проверить до конвертации. `default_capabilities()` устанавливает `has_null`, `has_heterogeneous_arrays` и `single_root` в `true`. Сохранение комментариев, байты, даты/время со смещением и локальные, длительности, ссылки и сохранение порядка ключей по умолчанию равны `false`. Каждый адаптер объявляет возможности, поддерживаемые его кодеком.

Адаптер TOML (`toml_format()`) сообщает `has_heterogeneous_arrays` как `true`. Например, `parse_table` читает `items = [1, true, "two"]` как целое число, булево значение и строку в этом порядке. Таблицы TOML используют `Map`, поэтому `preserves_key_order` равно `false`. Сериализатор TOML выводит имена таблиц и ключи в отсортированном порядке и сохраняет порядок элементов массивов, включая массивы таблиц.

Адаптер JSON (`json_format()`) сохраняет целые числа, числа с плавающей точкой, строки, булевы значения, `null`, массивы и объекты. Его сериализатор возвращает `ConfigErrorKind.InvalidNumber` для неконечных чисел с плавающей точкой и `ConfigErrorKind.UnsupportedFeature` для таких значений, как байты, даты и длительности. Некорректный документ несёт строку, столбец и байтовое смещение парсера JSON.

Для межформатной конвертации `convert_value_to_text` и `convert_text` применяют объявленные возможности целевого формата (а `validate_conversion(value, dst_caps)` сообщает о функциях, которые будут потеряны, без записи вывода). При `LossPolicy.AcceptWithWarnings` байтовое значение, направляемое в JSON, преобразуется в строку в стандартном алфавите Base64 с дополнением. Возвращаемый `ConvertedDocument` содержит поля `text` и `warnings`. Каждое `ConversionWarning` указывает исходную `feature`, её целевое представление `coerced_to` и `path` в исходном документе. Используйте `LossPolicy.Reject`, чтобы получить ошибку `ConfigErrorKind.LossyConversion`, когда целевой формат не может напрямую представить значение, или `LossPolicy.Accept` для молчаливого приведения.

## Точки входа верхнего уровня {#top-level-entry-points}

`core.configuration` экспортирует лениво инициализируемый встроенный реестр (`builtin_registry()`), предварительно заполненный адаптерами TOML и JSON, а также четыре вспомогательные функции:

```text
builtin_registry() -> &'static FormatRegistry
load_text(text: &Text, format_id: &FormatId) -> Result<ConfigValue, ConfigError>
load_text_for_path(text: &Text, filename: &Text) -> Result<ConfigValue, ConfigError>
dump_text(value: &ConfigValue, format_id: &FormatId) -> Result<Text, ConfigError>
convert(text: &Text, src_id: &FormatId, dst_id: &FormatId, policy: LossPolicy) -> Result<ConvertedDocument, ConfigError>
```

Пользовательские адаптеры, реализующие `ConfigFormat`, можно добавить в собственный реестр, созданный через `registry_new()`, либо в `builtin_registry()` с помощью `register_format`.

## Таксономия ошибок {#error-taxonomy}

`ConfigError` несёт формат, сообщивший об ошибке, структурированный вид ошибки и сообщение. Вызывающая сторона может читать каждое поле напрямую. Для ошибки с позицией в исходном тексте `line` и `column` начинаются с единицы. Столбец отсчитывает байты UTF-8 от начала строки. `byte_offset` отсчитывает байты от начала документа начиная с нуля.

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

`config_err` конструирует ошибку с полем `path`, равным `Maybe.None`. `with_path(error, path)` возвращает ошибку с указанным путём документа, сохраняя формат, вид, позицию в источнике и сообщение. `config_error_kind_name(&kind)` возвращает каноническое имя варианта, а `category(&kind)` сопоставляет каждый `ConfigErrorKind` с пятиуровневой `ConfigErrorCategory` (`EcClient`, `EcUpstream`, `EcResource`, `EcConversion`, `EcInternal`).

`core.configuration.error` предоставляет канонические вспомогательные функции для `FormatId` (`format_id_toml`, `format_id_json`, `format_id_yaml`, `format_id_jsonc`, `format_id_json5`, `format_id_ini`, `format_id_properties`, `format_id_hcl`, `format_id_hocon`, `format_id_nestedtext`, `format_id_kdl`, `format_id_cue`, `format_id_dhall`). Встроенные адаптеры поставляются только для TOML и JSON; остальные идентификаторы доступны для пользовательских или внешних адаптеров. `core.configuration.json.from_json_error` переводит `JsonError` в `ConfigError`, сохраняя исходные координаты и сообщение.

`FormatId` принимает 1–32 байта ASCII: первый должен быть строчной буквой `a`–`z`, остальные могут быть строчными буквами, цифрами, `_` или `-`. Это уточнённый `Text` с явными реализациями `PartialEq`, `Eq`, `Clone`, `Hash` и `Debug`. Сравнение и хеширование обращаются к базовому тексту через неизменяемые заимствования; равные идентификаторы имеют тот же хеш, что и их текстовый носитель. Отладочное форматирование напрямую заключает проверенный идентификатор в двойные кавычки, поскольку допустимый алфавит ASCII не содержит символов, требующих экранирования.

Поле `kind` определяет конкретный сбой:

| Группа | Виды |
|---|---|
| Синтаксические | `UnexpectedEof` `UnexpectedChar` `InvalidEscape` `InvalidNumber` `InvalidUnicode` `InvalidDateTime` `InvalidDuration` `InvalidIndent` `InvalidEncoding` `TrailingGarbage` |
| Структурные | `EmptyKey` `DuplicateKey` `KeyAfterValue` `RedefineSuperTable` `TypeMismatchInArray` `UnclosedBlock` |
| Ограничения ресурсов | `DepthLimit` `StringTooLong` `TableTooLarge` `ArrayTooLarge` `TotalSizeExceeded` |
| Семантика / схема | `SchemaViolation` `RefinementViolation` `UnknownField` `ValueOutOfRange` `InvalidReference` `CircularReference` |
| Конвертация | `LossyConversion` `UnsupportedFeature` |
| Ввод-вывод | `IoFileNotFound` `IoPermissionDenied` `IoOther` |

## Пример композиции {#composition-example}

Эта функция преобразует документ TOML, содержащий совместимые с JSON значения. Например, `answer = 42` даёт `{"answer":42}`. Если разбор или сериализация завершаются неудачей, вызывающая сторона получает соответствующую ошибку.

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

Используйте `core.base.env.vars()`, чтобы прочитать снимок переменных окружения процесса. Каждая итерация выдаёт пару `(Text, Text)` с именем и значением.

```verum
mount core.base.env.{vars};

for (key, value) in vars() {
    // fold into your own overlay however your merge strategy wants it
}
```

В `core.configuration` нет встроенного типизированного загрузчика по схеме, рекурсивного слияния слоёв или интерполятора переменных окружения. Прикладной код собирает значения по умолчанию, разобранные документы и наложения окружения напрямую из `ConfigValue`, `ConfigFormat` и `core.base.env.vars()`.
