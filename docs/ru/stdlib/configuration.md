---
sidebar_position: 11
title: configuration
description: "Подсистема конфигурации, независимая от формата — модель ConfigValue, FormatRegistry, адаптеры TOML 1.0 и JSON, межформатная конвертация с проверкой возможностей и таксономия ConfigError."
status: partial
status_detail: "Тесты соответствия интерпретатора проходят для core-tests/configuration/{error,format,value,merge,convert,toml,json}, покрывая идентификаторы форматов, маршрутизацию ConfigError, Clone/Debug/Eq для ConfigValue, слияние слоёв, конвертацию с проверкой возможностей и круговое преобразование TOML 1.0 / JSON. Очистка Shared<dyn ConfigFormat> в интерпретаторе и паритет нативного AOT отслеживаются отдельно."
locale: "ru"
canonicalId: "stdlib/configuration"
canonicalSha256: "4e610e6b1e6346b7"
slug: "/ru/docs/stdlib/configuration"
---

# `core.configuration` — Универсальная подсистема конфигурации {#core-configuration-universal-configuration-subsystem}

`core.configuration` предоставляет единый интерфейс на уровне **Ring 2 (data)** для разбора, сериализации и конвертации конфигурационных документов между форматами через общее представление `ConfigValue`. Встроенные адаптеры поддерживают **TOML 1.0** (`core.configuration.toml`) и **JSON** (`core.configuration.json`), а пользовательские форматы подключаются к тому же реестру `FormatRegistry` через протокол `ConfigFormat`.

**Когда выбирать `core.configuration`, а когда `core.encoding`:**

- Используйте `core.configuration` для конфигурационных файлов, редактируемых человеком (манифестов, настроек сервисов, документов TOML), автоопределения формата по пути/расширению/MIME и межформатной конвертации с проверкой возможностей и явными политиками потерь.
- Используйте [`core.encoding`](/ru/docs/stdlib/encoding) напрямую для машинного обмена в сетевых форматах (JSON, Base64, hex, varint, JSON Pointer) без абстракций конфигурационного концентратора.

## Быстрый старт {#quick-start}

### Чистый разбор TOML и помощники идентификаторов форматов (выполняется без дискового ввода-вывода) {#pure-toml-helpers}

```verum
mount core.configuration.toml.{parse, stringify_pretty};
mount core.configuration.{format_id_json, format_id_toml};
mount core.configuration.error.{ConfigErrorKind, config_error_kind_name};

fn main() {
    let src = "name = \"orders-api\"\nport = 8080\n";
    let doc = parse(&src).unwrap();
    let rendered = stringify_pretty(&doc);
    assert(rendered.contains("orders-api"));
    assert(rendered.contains("8080"));
    assert(format_id_toml() != format_id_json());
    let name = config_error_kind_name(&ConfigErrorKind.UnexpectedEof);
    assert_eq(name, "UnexpectedEof");
    print(f"configuration ok: toml={format_id_toml()}, kind={name}\n");
}
```

### Автоматическое определение формата по пути к файлу {#auto-detect-format}

```verum
mount core.configuration.{
    ConfigError, format_id_json, load_text_for_path, dump_text,
};
mount core.configuration.value.{as_int, as_string, as_table};

fn load_and_export(toml_source: &Text) -> Result<Text, ConfigError> {
    // Автоопределение формата по расширению имени файла через builtin_registry().
    let filename = "Verum.toml";
    let doc = load_text_for_path(toml_source, &filename)?;
    let root = as_table(&doc).unwrap();
    let k_name = "name".to_text();
    let k_port = "port".to_text();
    let name_val = root.get_key_value(&k_name).unwrap().1;
    let port_val = root.get_key_value(&k_port).unwrap().1;
    let name = as_string(name_val).unwrap();
    let port = as_int(port_val).unwrap();
    assert(!name.is_empty());
    assert(port > 0);

    // Сериализация разобранного ConfigValue в JSON через builtin_registry().
    let dst_fmt = format_id_json();
    dump_text(&doc, &dst_fmt)
}
```

## Выбор API конфигурации {#choosing-a-configuration-api}

| Задача | API | Примечания |
| --- | --- | --- |
| Напрямую разбирать или форматировать TOML 1.0 | `core.configuration.toml.{parse, stringify, stringify_pretty}` | Прямой интерфейс `TomlValue` / `TomlError` без накладных расходов на поиск в реестре |
| Автоматически определять формат конфигурации по имени файла | `load_text_for_path(text, &filename)` | Маршрутизирует `.toml` и `.json` через `builtin_registry()` в `ConfigValue` |
| Разбирать или сериализовать с явным идентификатором формата | `load_text` / `dump_text` (`format_id_toml()`, `format_id_json()`) | Детерминированный выбор формата без опоры на расширения файлов |
| Конвертировать документы между форматами с проверкой точности | `convert(text, &src_id, &dst_id, policy)` | Применяет `LossPolicy` и сообщает `ConversionWarning`, когда целевому формату не хватает исходных типов |
| Накладывать переопределения окружения поверх базовых значений по умолчанию | `merge_values` / `merge_tables` (`core.configuration.value`) | Рекурсивное глубокое слияние слоёв для таблиц `ConfigValue` |
| Машинный обмен в сетевых форматах (JSON, Base64, hex, varint) | [`core.encoding`](/ru/docs/stdlib/encoding) | Более низкоуровневые кодеки без абстракций конфигурационного концентратора и наложения слоёв |

## Структура модуля {#module-layout}

| Файл | Содержимое |
| --- | --- |
| `mod.vr` | Корневые реэкспорты, `builtin_registry`, `load_text`, `load_text_for_path`, `dump_text`, `convert`. |
| `value.vr` | 14-вариантный АТД `ConfigValue`, предикаты (`is_*`), методы доступа (`as_*`), `type_name`, конструкторы и рекурсивное слияние слоёв (`merge_values`, `merge_tables`). |
| `format.vr` | `ConfigFormat`, `ConfigFormatOptions`, `FormatCapabilities`, `FormatRegistry`, помощники поиска и определения формата. |
| `convert.vr` | `LossPolicy`, `ConversionWarning`, `ConvertedDocument`, `convert_value_to_text`, `convert_text`, `validate_conversion`. |
| `error.vr` | `FormatId`, `ConfigError`, `ConfigErrorKind`, `ConfigErrorCategory`, `config_err`, `with_path`, `category`, `config_error_kind_name` и канонические помощники `format_id_*`. |
| `toml.vr` | Парсер TOML 1.0 (`parse`, `parse_table`), сериализатор (`stringify`, `stringify_pretty`), `TomlValue`, `TomlError`, `TomlErrorKind`, `to_config_value`, `from_config_value`, `TomlFormat`, `toml_format`, `register`. |
| `json.vr` | Адаптер JSON (`JsonFormat`, `json_format`) поверх `core.encoding.json` с `json_to_config_value`, `json_from_config_value`, `from_json_error` и `register_json_format`. |

## Точки входа верхнего уровня (`core.configuration`) {#top-level-entry-points-core-configuration}

Корень модуля хранит лениво инициализируемый одиночный реестр (`builtin_registry()`), который при первом обращении регистрирует адаптеры TOML и JSON.

| Функция | Сигнатура | Поведение |
| --- | --- | --- |
| `builtin_registry` | `fn builtin_registry() -> &'static FormatRegistry` | Возвращает общий реестр, предварительно заполненный TOML и JSON. |
| `load_text` | `fn load_text(text: &Text, format_id: &FormatId) -> Result<ConfigValue, ConfigError>` | Разбирает `text` с помощью зарегистрированного адаптера для `format_id`. |
| `load_text_for_path` | `fn load_text_for_path(text: &Text, filename: &Text) -> Result<ConfigValue, ConfigError>` | Автоматически определяет формат по расширению `filename` и разбирает `text`. |
| `dump_text` | `fn dump_text(value: &ConfigValue, format_id: &FormatId) -> Result<Text, ConfigError>` | Сериализует `value` с помощью зарегистрированного адаптера для `format_id`. |
| `convert` | `fn convert(text: &Text, src_id: &FormatId, dst_id: &FormatId, policy: LossPolicy) -> Result<ConvertedDocument, ConfigError>` | Разбирает через `src_id`, применяет проверки возможностей согласно `policy` и сериализует через `dst_id`. |

## `ConfigValue` — универсальный концентратор значений {#configvalue-universal-value-hub}

`ConfigValue` реализует `Clone` (рекурсивное глубокое копирование), `Debug`, структурные `PartialEq` и `Eq`. Каждый адаптер формата выполняет разбор в `ConfigValue` и сериализует поддерживаемые варианты обратно в текст.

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

### Предикаты, методы доступа и конструкторы {#predicates-accessors-and-constructors}

Все перечисленные ниже функции определены в `core.configuration.value` и реэкспортируются в `core.configuration`:

| Группа | Функции | Примечания |
| --- | --- | --- |
| Предикаты (`&ConfigValue -> Bool`) | `is_null`, `is_bool`, `is_int`, `is_float`, `is_number`, `is_string`, `is_bytes`, `is_datetime`, `is_duration`, `is_array`, `is_table`, `is_tagged` | `is_number` соответствует `ConfigInt` или `ConfigFloat`; `is_datetime` соответствует всем четырём временным вариантам. |
| Доступ к значениям | `as_bool(&ConfigValue) -> Maybe<Bool>`, `as_int(&ConfigValue) -> Maybe<Int>`, `as_float(&ConfigValue) -> Maybe<Float>` | `as_float` также расширяет `ConfigInt` до `Float`. |
| Заимствующий доступ | `as_string -> Maybe<&Text>`, `as_bytes -> Maybe<&List<Byte>>`, `as_array -> Maybe<&List<ConfigValue>>`, `as_table -> Maybe<&Map<Text, ConfigValue>>` | Заимствует содержимое без клонирования. |
| Диагностика | `type_name(&ConfigValue) -> Text` | Возвращает `"null"`, `"bool"`, `"int"`, `"float"`, `"string"`, `"bytes"`, `"offset-datetime"`, `"local-datetime"`, `"local-date"`, `"local-time"`, `"duration"`, `"array"`, `"table"` или `"tagged:<tag>"`. |
| Конструкторы | `null()`, `bool_v(Bool)`, `int_v(Int)`, `float_v(Float)`, `string_v(Text)`, `array_v(List<ConfigValue>)`, `table_v(Map<Text, ConfigValue>)`, `empty_table()`, `empty_array()` | Лаконичные строители значений для программного конструирования. |
| Слияние слоёв | `merge_values(base: &ConfigValue, overlay: &ConfigValue) -> ConfigValue`, `merge_tables(base: &Map<Text, ConfigValue>, overlay: &Map<Text, ConfigValue>) -> Map<Text, ConfigValue>` | Неизменяемое рекурсивное слияние: вложенные записи `ConfigTable` объединяются по ключам, тогда как скаляры и массивы из `overlay` заменяют `base`. |

## `ConfigFormat`, `FormatCapabilities` и `FormatRegistry` {#configformat-formatcapabilities-and-formatregistry}

### Протокол `ConfigFormat` и `ConfigFormatOptions` {#configformat-protocol-and-configformatoptions}

`ConfigFormat` расширяет `Send + Sync`, чтобы адаптеры можно было безопасно разделять между потоками внутри `FormatRegistry`:

```verum
public type ConfigFormat is protocol extends Send + Sync {
    fn format_id(&self) -> FormatId;
    fn display_name(&self) -> Text;
    fn extensions(&self) -> List<Text>;
    fn mime_types(&self) -> List<Text>;
    fn capabilities(&self) -> FormatCapabilities;
    fn parse(&self, source: &Text) -> Result<ConfigValue, ConfigError>;
    fn parse_with_options(&self, source: &Text, options: &ConfigFormatOptions) -> Result<ConfigValue, ConfigError>;
    fn stringify(&self, value: &ConfigValue) -> Result<Text, ConfigError>;
    fn stringify_with_options(&self, value: &ConfigValue, options: &ConfigFormatOptions) -> Result<Text, ConfigError>;
};
```

`ConfigFormatOptions` содержит публичное поле `payload: ConfigValue`. `empty_options()` создаёт пустую таблицу; адаптеры без настраиваемых параметров вызывают `options.require_empty(format_id)`, возвращающий `ConfigErrorKind.UnsupportedFeature` для любого непустого `payload`.

### `FormatCapabilities` {#formatcapabilities}

Каждое поле `FormatCapabilities` имеет публичный тип `Bool`. `default_capabilities()` включает `has_null`, `has_heterogeneous_arrays` и `single_root`, а все остальные поля устанавливает в `false`:

| Поле | `default_capabilities()` / `JsonFormat` | `TomlFormat` |
| --- | --- | --- |
| `preserves_comments` | `false` | `false` |
| `has_null` | `true` | `false` |
| `has_bytes` | `false` | `false` |
| `has_offset_datetime` | `false` | `true` |
| `has_local_datetime` | `false` | `true` |
| `has_duration` | `false` | `false` |
| `has_references` | `false` | `false` |
| `has_heterogeneous_arrays` | `true` | `true` |
| `preserves_key_order` | `false` | `false` |
| `single_root` | `true` | `true` |

### `FormatRegistry` {#formatregistry}

`FormatRegistry` хранит записи `Shared<dyn ConfigFormat>` под `RwLock`. При поиске дескриптор `Shared` клонируется, а блокировка чтения снимается до запуска кода адаптера. Поиск по расширению, пути и MIME нечувствителен к регистру ASCII.

| Функция | Сигнатура | Описание |
| --- | --- | --- |
| `registry_new` | `fn registry_new() -> FormatRegistry` | Создаёт пустой приватный реестр. |
| `register_format` | `fn register_format(reg: &FormatRegistry, fmt: Shared<dyn ConfigFormat>) -> Result<(), Text>` | Регистрирует адаптер; отклоняет повторяющиеся `format_id`. |
| `get_format` | `fn get_format(reg: &FormatRegistry, id: &FormatId) -> Maybe<Shared<dyn ConfigFormat>>` | Поиск по точному `FormatId`. |
| `detect_by_extension` | `fn detect_by_extension(reg: &FormatRegistry, ext: &Text) -> Maybe<Shared<dyn ConfigFormat>>` | Сопоставляет расширение (без ведущей точки) без учёта регистра. |
| `detect_by_path` | `fn detect_by_path(reg: &FormatRegistry, path: &Text) -> Maybe<Shared<dyn ConfigFormat>>` | Извлекает расширение последнего сегмента пути и сопоставляет его. |
| `detect_by_mime` | `fn detect_by_mime(reg: &FormatRegistry, mime: &Text) -> Maybe<Shared<dyn ConfigFormat>>` | Сопоставляет зарегистрированный MIME-тип без учёта регистра. |
| `registered_ids` | `fn registered_ids(reg: &FormatRegistry) -> List<FormatId>` | Снимок всех зарегистрированных значений `FormatId`. |

:::note{title="Замечание о деструкторе в интерпретаторе"}
В интерпретаторе уничтожение последнего владельца `Shared<dyn ConfigFormat>` после успешного поиска в реестре и вызова адаптера сейчас сообщает об ошибке очистки.
:::

## Межформатная конвертация и `LossPolicy` {#cross-format-conversion-and-losspolicy}

`core.configuration.convert` объединяет разбор, проверку возможностей, приведение и сериализацию:

| Элемент | Сигнатура / Поля | Описание |
| --- | --- | --- |
| `LossPolicy` | `Reject`, `Accept`, `AcceptWithWarnings` | Определяет, должны ли неподдерживаемые возможности целевого формата завершаться ошибкой (`ConfigErrorKind.LossyConversion`), приводиться молча или приводиться со структурированными предупреждениями. |
| `ConversionWarning` | `{ public feature: Text, public coerced_to: Text, public path: Text }` | Описывает одно приведённое значение и его путь через точку/индекс (`""` в корне). |
| `ConvertedDocument` | `{ public text: Text, public warnings: List<ConversionWarning> }` | Целевой текст плюс собранные предупреждения (пусто при `Reject` и `Accept`). |
| `validate_conversion` | `fn validate_conversion(value: &ConfigValue, dst_caps: &FormatCapabilities) -> List<Text>` | Пробный проход, возвращающий записи `"<path>: <feature>"` (`"<root>: <feature>"` в корне; `"local-date-or-time"` для `ConfigLocalDate`/`ConfigLocalTime`; не выполняет рекурсивный спуск в полезную нагрузку `ConfigTagged`) для каждого значения, которое будет потеряно; пустой список означает конвертацию без потерь. |
| `convert_value_to_text` | `fn convert_value_to_text(value: &ConfigValue, dst: &dyn ConfigFormat, policy: LossPolicy) -> Result<ConvertedDocument, ConfigError>` | Приводит `value` к `dst.capabilities()` согласно `policy` и сериализует в текст. |
| `convert_text` | `fn convert_text(source: &Text, src: &dyn ConfigFormat, dst: &dyn ConfigFormat, policy: LossPolicy) -> Result<ConvertedDocument, ConfigError>` | Разбирает `source` с помощью `src`, затем запускает `convert_value_to_text` в `dst`. |

Когда `policy` равна `Accept` или `AcceptWithWarnings`, возможности, отсутствующие в `FormatCapabilities` целевого формата, приводятся следующим образом:

| Исходный вариант | Проверяемая возможность назначения | Приведённое представление |
| --- | --- | --- |
| `ConfigNull` | `has_null` | Пустая строка `""` (`coerced_to: "empty-string"`). |
| `ConfigBytes` | `has_bytes` | Стандартная строка Base64 с выравниванием (`coerced_to: "base64-string"`). |
| `ConfigOffsetDateTime` | `has_offset_datetime` | Строка RFC 3339 (`coerced_to: "string"`). |
| `ConfigLocalDateTime` / `ConfigLocalDate` / `ConfigLocalTime` | `has_local_datetime` | Строка RFC 3339 (`coerced_to: "string"`). |
| `ConfigDuration` | `has_duration` | Компактный текст длительности (`"0s"`, `"Xns"`, `"Xms"`, `"Xs"`, `"Xm"`, `"Xh"`, с ведущим `"-"` для отрицательных длительностей; `coerced_to: "string"`). |
| `ConfigTagged(tag, payload)` | *(всегда с потерями)* | Отбрасывает тег и рекурсивно приводит `payload` (`coerced_to: "untagged-payload"`). |
| Разнородный `ConfigArray` | `has_heterogeneous_arrays` | Массив строковых представлений значений элементов (`""` для null, `"true"`/`"false"` для булевых значений, десятичный текст для целых/чисел с плавающей запятой, исходный текст для строк, Base64 для байтов, RFC 3339 для временных типов, компактный текст для длительностей, полезная нагрузка без тега для тегированных значений, `[a, b]` для вложенных массивов и `{k=v}` для вложенных таблиц; `coerced_to: "string-array"`). |

## Встроенные адаптеры форматов {#built-in-format-adapters}

### `core.configuration.toml` — TOML 1.0 {#core-configuration-toml-toml-1-0}

`core.configuration.toml` реализует строгий парсер и сериализатор [TOML 1.0.0](https://toml.io/en/v1.0.0) со встроенными ограничениями ресурсов (глубина 128, строка 32 МиБ, массив 1 000 000 элементов, таблица 1 000 000 ключей).

- **`TomlValue` (10 вариантов):** `TomlString(Text)`, `TomlInt(Int)`, `TomlFloat(Float)`, `TomlBool(Bool)`, `TomlOffsetDateTime(Rfc3339Time)`, `TomlLocalDateTime(Rfc3339Time)`, `TomlLocalDate(Rfc3339Time)`, `TomlLocalTime(Rfc3339Time)`, `TomlArray(List<TomlValue>)`, `TomlTable(Map<Text, TomlValue>)`.
- **`TomlError` и `TomlErrorKind`:** `TomlError` предоставляет `kind(&self) -> &TomlErrorKind`, `position(&self) -> (Int, Int)` (строка и байтовый столбец UTF-8 с 1-индексацией) и `message(&self) -> &Text`, а также реализует `Display`, `Debug`, `PartialEq` и `Eq`. `TomlErrorKind` содержит 16 вариантов (`UnexpectedEof`, `UnexpectedChar`, `InvalidEscape`, `InvalidNumber`, `InvalidUnicode`, `InvalidDateTime`, `DuplicateKey`, `DepthLimit`, `StringTooLong`, `TableTooLarge`, `ArrayTooLarge`, `TrailingGarbage`, `EmptyKey`, `KeyAfterValue`, `RedefineSuperTable`, `TypeMismatchInArray`).

| Функция | Сигнатура | Описание |
| --- | --- | --- |
| `parse` | `fn parse(source: &Text) -> Result<TomlValue, TomlError>` | Разбирает документ TOML как `TomlValue.TomlTable`. |
| `parse_table` | `fn parse_table(source: &Text) -> Result<Map<Text, TomlValue>, TomlError>` | Разбирает непосредственно в карту корневой таблицы. |
| `stringify` | `fn stringify(value: &TomlValue) -> Text` | Компактное строчное представление. |
| `stringify_pretty` | `fn stringify_pretty(value: &TomlValue) -> Text` | Многострочная разметка таблиц с отсортированными ключами/подтаблицами при сохранении порядка элементов в массивах таблиц. |
| `to_config_value` | `fn to_config_value(t: &TomlValue) -> ConfigValue` | Вложение в `ConfigValue` без потерь. |
| `from_config_value` | `fn from_config_value(v: &ConfigValue) -> Result<TomlValue, ConfigError>` | Частичная обратная функция; отклоняет `ConfigNull`, `ConfigBytes`, `ConfigDuration` и `ConfigTagged` с `UnsupportedFeature`. |
| `toml_format` / `TomlFormat` | `fn toml_format() -> TomlFormat` | Адаптер `ConfigFormat` (`format_id = "toml"`, расширение `"toml"`, MIME `"application/toml"` и `"text/x-toml"`). |
| `register` | `fn register(reg: &FormatRegistry) -> Result<(), Text>` | Регистрирует `TomlFormat` в `reg`. |

### `core.configuration.json` — JSON {#core-configuration-json-json}

`core.configuration.json` оборачивает `core.encoding.json` в адаптер `ConfigFormat` (`format_id = "json"`, расширение `"json"`, MIME `"application/json"`). В отличие от `core.configuration.toml`, его вспомогательные функции преобразования имеют префикс `json_`:

| Функция | Сигнатура | Описание |
| --- | --- | --- |
| `json_format` / `JsonFormat` | `fn json_format() -> JsonFormat` | Конструирует адаптер JSON `ConfigFormat`. |
| `json_to_config_value` | `fn json_to_config_value(value: &JsonValue) -> ConfigValue` | Вложение без потерь с сохранением `JsonInt`, `JsonFloat`, `JsonNull`, массивов и объектов. |
| `json_from_config_value` | `fn json_from_config_value(value: &ConfigValue) -> Result<JsonValue, ConfigError>` | Отклоняет неконечные числа с плавающей запятой (`InvalidNumber`) и не-JSON варианты, такие как байты, даты/время, длительности и тегированные значения (`UnsupportedFeature`). |
| `from_json_error` | `fn from_json_error(error: JsonError) -> ConfigError` | Преобразует `JsonError` с сохранением строки, столбца, байтового смещения и сообщения. |
| `register_json_format` | `fn register_json_format(registry: &FormatRegistry) -> Result<(), Text>` | Регистрирует `JsonFormat` в `registry`. |

## Таксономия ошибок {#error-taxonomy}

`ConfigError` хранит исходный `format_id`, структурированный `kind`, координаты в источнике (`line` и `column` индексируются с 1 со столбцами в байтах UTF-8; `byte_offset` индексируется с 0), человекочитаемое `message` и необязательный путь в документе `path`:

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

- `config_err(format_id, kind, line, column, byte_offset, message) -> ConfigError` устанавливает `path` в `Maybe.None`.
- `with_path(err: ConfigError, path: Text) -> ConfigError` прикрепляет `Maybe.Some(path)`, сохраняя все остальные поля.
- `category(k: &ConfigErrorKind) -> ConfigErrorCategory` отображает каждый вид ошибки в пятиуровневый `ConfigErrorCategory` (`EcClient`, `EcUpstream`, `EcResource`, `EcConversion`, `EcInternal`). `ConfigError`, `ConfigErrorKind` и `ConfigErrorCategory` реализуют `Display`, `Debug`, `PartialEq`, `Eq` и `Clone`.
- `core.configuration.error.config_error_kind_name(k: &ConfigErrorKind) -> Text` возвращает каноническое имя варианта. Обратите внимание, что `config_error_kind_name` находится в **`core.configuration.error`** и **не** реэкспортируется из корня `core.configuration`.

### `FormatId` и канонические помощники {#formatid-and-canonical-helpers}

`FormatId` — это уточнённый `Text`, принимающий 1–32 байта ASCII: первый байт должен быть строчной латинской буквой `a`–`z`, а остальные могут быть `a`–`z`, `0`–`9`, `_` или `-`. Он реализует `PartialEq`, `Eq`, `Clone`, `Hash` и `Debug` напрямую поверх своего носителя `Text`.

`core.configuration.error` (реэкспортируется в корне) определяет 13 канонических фабрик `FormatId`: `format_id_toml`, `format_id_json`, `format_id_yaml`, `format_id_jsonc`, `format_id_json5`, `format_id_ini`, `format_id_properties`, `format_id_hcl`, `format_id_hocon`, `format_id_nestedtext`, `format_id_kdl`, `format_id_cue` и `format_id_dhall`. Встроенные адаптеры поставляются только для TOML и JSON; остальные идентификаторы зарезервированы для пользовательских адаптеров, регистрируемых в `FormatRegistry`.

### Варианты `ConfigErrorKind` {#configerrorkind-variants}

| Группа | `ConfigErrorCategory` | Варианты |
| --- | --- | --- |
| Синтаксические | `EcClient` | `UnexpectedEof`, `UnexpectedChar`, `InvalidEscape`, `InvalidNumber`, `InvalidUnicode`, `InvalidDateTime`, `InvalidDuration`, `InvalidIndent`, `InvalidEncoding`, `TrailingGarbage` |
| Структурные | `EcClient` | `EmptyKey`, `DuplicateKey`, `KeyAfterValue`, `RedefineSuperTable`, `TypeMismatchInArray`, `UnclosedBlock` |
| Семантические / схемы | `EcClient` | `SchemaViolation`, `RefinementViolation`, `UnknownField`, `ValueOutOfRange`, `InvalidReference`, `CircularReference` |
| Ресурсные ограничения | `EcResource` | `DepthLimit`, `StringTooLong`, `TableTooLarge`, `ArrayTooLarge`, `TotalSizeExceeded` |
| Конвертация | `EcConversion` | `LossyConversion`, `UnsupportedFeature` |
| Ввод-вывод | `EcUpstream` | `IoFileNotFound`, `IoPermissionDenied`, `IoOther` |

## Практические примеры TOML ↔ JSON {#worked-toml-json-examples}

### Прямая композиция адаптеров (подмножество без потерь) {#direct-adapter-composition-lossless-subset}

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

### Конвертация с проверкой возможностей и предупреждениями {#capability-checked-conversion-with-warnings}

Когда документ TOML содержит нативную дату-время (отсутствующую в JSON), `LossPolicy.AcceptWithWarnings` приводит её к строке RFC 3339 и сообщает точный путь в документе:

```verum
mount core.configuration.{
    ConfigError, ConvertedDocument, LossPolicy, convert_text,
};
mount core.configuration.json.json_format;
mount core.configuration.toml.toml_format;

fn export_manifest_json(toml_doc: &Text) -> Result<ConvertedDocument, ConfigError> {
    let src = toml_format();
    let dst = json_format();
    let converted = convert_text(toml_doc, &src, &dst, LossPolicy.AcceptWithWarnings)?;
    for w in converted.warnings.iter() {
        print(f"coerced {w.path}: {w.feature} -> {w.coerced_to}");
    }
    Result.Ok(converted)
}
```

### Наложение конфигурации и переменных окружения {#layering-configuration-and-environment-variables}

Используйте `merge_values` / `merge_tables`, чтобы накладывать значения по умолчанию, настройки из файлов и переопределения из окружения без изменения исходных данных (`core.configuration` не включает встроенного типизированного связывателя схем или интерполятора шаблонов):

```verum
mount core.base.env.vars;
mount core.configuration.{ConfigValue, merge_tables, string_v};

fn overlay_env_prefix(base: &Map<Text, ConfigValue>, prefix: &Text) -> Map<Text, ConfigValue> {
    let mut env_layer: Map<Text, ConfigValue> = Map.new();
    for (key, value) in vars() {
        if key.starts_with(prefix) {
            let trimmed = key.substring(prefix.len(), key.len()).to_lowercase();
            env_layer.insert(trimmed, string_v(value));
        }
    }
    merge_tables(base, &env_layer)
}
```

## Статус {#status}

| Файл | Статус | Примечания |
| --- | --- | --- |
| `error.vr` | **partial** | [core-tests/configuration/error](https://github.com/verum-lang/verum/tree/main/core-tests/configuration/error) — `FormatId`, `ConfigErrorKind`, `ConfigErrorCategory`, `category`, `config_err` и `with_path`. |
| `value.vr` | **partial** | [core-tests/configuration/value](https://github.com/verum-lang/verum/tree/main/core-tests/configuration/value) и [core-tests/configuration/merge](https://github.com/verum-lang/verum/tree/main/core-tests/configuration/merge) — предикаты, методы доступа, рекурсивные `Clone`/`Debug`/`Eq` для `ConfigValue` и `merge_values`/`merge_tables`. |
| `format.vr` | **partial** | [core-tests/configuration/format](https://github.com/verum-lang/verum/tree/main/core-tests/configuration/format) и [core-tests/configuration/registry](https://github.com/verum-lang/verum/tree/main/core-tests/configuration/registry) — параметры протокола и возможности покрыты в интерпретаторе; очистка `Shared<dyn ConfigFormat>` отслеживается отдельно. |
| `convert.vr` | **partial** | [core-tests/configuration/convert](https://github.com/verum-lang/verum/tree/main/core-tests/configuration/convert) — валидация, приведение `LossPolicy` и диагностика вложенных путей. |
| `toml.vr` | **partial** | [core-tests/configuration/toml](https://github.com/verum-lang/verum/tree/main/core-tests/configuration/toml) — парсер, форматирующий писатель, пути таблиц и тестовые манифесты TOML 1.0. |
| `json.vr` | **partial** | [core-tests/configuration/json](https://github.com/verum-lang/verum/tree/main/core-tests/configuration/json) — круговой проход адаптера JSON и преобразование ошибок. |

## См. также {#see-also}

- [`core.encoding`](/ru/docs/stdlib/encoding) — базовые кодеки JSON и Base64.
- [`core.time`](/ru/docs/stdlib/time) — носители `Rfc3339Time` и `Duration`, встраиваемые в `ConfigValue`.
- [`core.cog`](/ru/docs/stdlib/cog) — манифесты пакетов, разбираемые с помощью `core.configuration.toml`.
- [`core.base`](/ru/docs/stdlib/base) — `core.base.env.vars()` для наложения переменных окружения процесса.
