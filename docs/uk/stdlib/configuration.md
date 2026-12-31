---
sidebar_position: 11
title: configuration
description: "Підсистема конфігурації, незалежна від формату — концентратор ConfigValue, FormatRegistry, адаптери TOML 1.0 та JSON, міжформатне перетворення з перевіркою можливостей і таксономія ConfigError."
status: partial
status_detail: "Тести відповідності інтерпретатора проходять для core-tests/configuration/{error,format,value,merge,convert,toml,json}, охоплюючи ідентифікатори форматів, маршрутизацію ConfigError, Clone/Debug/Eq для ConfigValue, злиття шарів, перетворення з перевіркою можливостей і кругові перетворення TOML 1.0 / JSON. Очищення Shared<dyn ConfigFormat> в інтерпретаторі та паритет нативного AOT відстежуються окремо."
locale: "uk"
canonicalId: "stdlib/configuration"
canonicalSha256: "4e610e6b1e6346b7"
slug: "/uk/docs/stdlib/configuration"
---

# `core.configuration` — універсальна підсистема конфігурації {#core-configuration-universal-configuration-subsystem}

`core.configuration` надає єдину поверхню на **Рівні 2 (data)** для розбору, серіалізації та перетворення конфігураційних документів між форматами через спільне подання `ConfigValue`. Вбудовані адаптери охоплюють **TOML 1.0** (`core.configuration.toml`) та **JSON** (`core.configuration.json`), а користувацькі формати підключаються до того самого `FormatRegistry` через протокол `ConfigFormat`.

**Коли обирати `core.configuration` замість `core.encoding`:**

- Використовуйте `core.configuration` для написаних людиною файлів конфігурації (маніфести, налаштування сервісів, документи TOML), автоматичного визначення формату за шляхом/розширенням/MIME та міжформатного перетворення з перевіркою можливостей і явними політиками втрат.
- Використовуйте [`core.encoding`](/uk/docs/stdlib/encoding) безпосередньо для машинного обміну в мережевих форматах (JSON, Base64, hex, varint, JSON Pointer) без абстракцій концентратора конфігурації.

## Швидкий старт {#quick-start}

### Чистий розбір TOML і допоміжні функції ідентифікаторів формату (виконується без дискового вводу-виводу) {#pure-toml-helpers}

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

### Автовизначення формату за шляхом до файла {#auto-detect-format}

```verum
mount core.configuration.{
    ConfigError, format_id_json, load_text_for_path, dump_text,
};
mount core.configuration.value.{as_int, as_string, as_table};

fn load_and_export(toml_source: &Text) -> Result<Text, ConfigError> {
    // Автовизначення формату за розширенням імені файла через builtin_registry().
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

    // Серіалізувати розібране ConfigValue у формат JSON через builtin_registry().
    let dst_fmt = format_id_json();
    dump_text(&doc, &dst_fmt)
}
```

## Вибір API конфігурації {#choosing-a-configuration-api}

| Потреба | API | Примітки |
| --- | --- | --- |
| Безпосередньо розбирати або форматувати TOML 1.0 | `core.configuration.toml.{parse, stringify, stringify_pretty}` | Пряма поверхня `TomlValue` / `TomlError` із нульовими накладними витратами на пошук у реєстрі |
| Автоматично визначати формат конфігурації за іменем файла | `load_text_for_path(text, &filename)` | Маршрутизує `.toml` і `.json` через `builtin_registry()` у `ConfigValue` |
| Розбирати або серіалізувати з явним ідентифікатором формату | `load_text` / `dump_text` (`format_id_toml()`, `format_id_json()`) | Детермінований вибір формату без залежності від розширень файлів |
| Перетворювати документи між форматами з перевіркою точності | `convert(text, &src_id, &dst_id, policy)` | Забезпечує дотримання `LossPolicy` і повертає `ConversionWarning`, коли цільовому формату бракує вихідних типів |
| Накладати перевизначення середовища поверх базових типових значень | `merge_values` / `merge_tables` (`core.configuration.value`) | Рекурсивне глибоке злиття шарів над таблицями `ConfigValue` |
| Машинний обмін у мережевих форматах (JSON, Base64, hex, varint) | [`core.encoding`](/uk/docs/stdlib/encoding) | Нижчорівневі кодеки без абстракцій концентратора конфігурації чи накладання шарів |

## Структура модулів {#module-layout}

| Файл | Вміст |
| --- | --- |
| `mod.vr` | Кореневі реекспорти, `builtin_registry`, `load_text`, `load_text_for_path`, `dump_text`, `convert`. |
| `value.vr` | 14-варіантний АТД `ConfigValue`, предикати (`is_*`), отримувачі (`as_*`), `type_name`, конструктори та рекурсивне злиття шарів (`merge_values`, `merge_tables`). |
| `format.vr` | `ConfigFormat`, `ConfigFormatOptions`, `FormatCapabilities`, `FormatRegistry`, помічники пошуку та визначення. |
| `convert.vr` | `LossPolicy`, `ConversionWarning`, `ConvertedDocument`, `convert_value_to_text`, `convert_text`, `validate_conversion`. |
| `error.vr` | `FormatId`, `ConfigError`, `ConfigErrorKind`, `ConfigErrorCategory`, `config_err`, `with_path`, `category`, `config_error_kind_name` та канонічні помічники `format_id_*`. |
| `toml.vr` | Парсер TOML 1.0 (`parse`, `parse_table`), серіалізатор (`stringify`, `stringify_pretty`), `TomlValue`, `TomlError`, `TomlErrorKind`, `to_config_value`, `from_config_value`, `TomlFormat`, `toml_format`, `register`. |
| `json.vr` | Адаптер JSON (`JsonFormat`, `json_format`) поверх `core.encoding.json` із `json_to_config_value`, `json_from_config_value`, `from_json_error` і `register_json_format`. |

## Точки входу верхнього рівня (`core.configuration`) {#top-level-entry-points-core-configuration}

Корінь модуля підтримує ліниво ініціалізований реєстр-одинак (`builtin_registry()`), який публікує адаптери TOML і JSON під час першого звернення.

| Функція | Сигнатура | Поведінка |
| --- | --- | --- |
| `builtin_registry` | `fn builtin_registry() -> &'static FormatRegistry` | Повертає спільний реєстр, попередньо заповнений TOML та JSON. |
| `load_text` | `fn load_text(text: &Text, format_id: &FormatId) -> Result<ConfigValue, ConfigError>` | Розбирає `text`, використовуючи зареєстрований адаптер для `format_id`. |
| `load_text_for_path` | `fn load_text_for_path(text: &Text, filename: &Text) -> Result<ConfigValue, ConfigError>` | Автоматично визначає формат за розширенням `filename` і розбирає `text`. |
| `dump_text` | `fn dump_text(value: &ConfigValue, format_id: &FormatId) -> Result<Text, ConfigError>` | Серіалізує `value`, використовуючи зареєстрований адаптер для `format_id`. |
| `convert` | `fn convert(text: &Text, src_id: &FormatId, dst_id: &FormatId, policy: LossPolicy) -> Result<ConvertedDocument, ConfigError>` | Розбирає за допомогою `src_id`, виконує перевірки можливостей згідно з `policy` та серіалізує за допомогою `dst_id`. |

## `ConfigValue` — універсальний концентратор значень {#configvalue-universal-value-hub}

`ConfigValue` реалізує `Clone` (рекурсивне глибоке копіювання), `Debug`, структурні `PartialEq` та `Eq`. Кожен адаптер формату розбирає документ у `ConfigValue` та серіалізує підтримувані варіанти назад у текст.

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

### Предикати, отримувачі та конструктори {#predicates-accessors-and-constructors}

Усі наведені нижче функції визначено в `core.configuration.value` і реекспортовано в `core.configuration`:

| Група | Функції | Примітки |
| --- | --- | --- |
| Предикати (`&ConfigValue -> Bool`) | `is_null`, `is_bool`, `is_int`, `is_float`, `is_number`, `is_string`, `is_bytes`, `is_datetime`, `is_duration`, `is_array`, `is_table`, `is_tagged` | `is_number` збігається з `ConfigInt` або `ConfigFloat`; `is_datetime` збігається з усіма чотирма часовими варіантами. |
| Отримувачі значень | `as_bool(&ConfigValue) -> Maybe<Bool>`, `as_int(&ConfigValue) -> Maybe<Int>`, `as_float(&ConfigValue) -> Maybe<Float>` | `as_float` також розширює `ConfigInt` до `Float`. |
| Запозичувальні отримувачі | `as_string -> Maybe<&Text>`, `as_bytes -> Maybe<&List<Byte>>`, `as_array -> Maybe<&List<ConfigValue>>`, `as_table -> Maybe<&Map<Text, ConfigValue>>` | Позичають корисне навантаження без клонування. |
| Діагностика | `type_name(&ConfigValue) -> Text` | Повертає `"null"`, `"bool"`, `"int"`, `"float"`, `"string"`, `"bytes"`, `"offset-datetime"`, `"local-datetime"`, `"local-date"`, `"local-time"`, `"duration"`, `"array"`, `"table"` або `"tagged:<tag>"`. |
| Конструктори | `null()`, `bool_v(Bool)`, `int_v(Int)`, `float_v(Float)`, `string_v(Text)`, `array_v(List<ConfigValue>)`, `table_v(Map<Text, ConfigValue>)`, `empty_table()`, `empty_array()` | Стислі будівники значень для програмного конструювання. |
| Злиття шарів | `merge_values(base: &ConfigValue, overlay: &ConfigValue) -> ConfigValue`, `merge_tables(base: &Map<Text, ConfigValue>, overlay: &Map<Text, ConfigValue>) -> Map<Text, ConfigValue>` | Незмінне рекурсивне злиття: вкладені записи `ConfigTable` об’єднуються за ключами, тоді як скаляри й масиви з `overlay` замінюють `base`. |

## `ConfigFormat`, `FormatCapabilities` та `FormatRegistry` {#configformat-formatcapabilities-and-formatregistry}

### Протокол `ConfigFormat` і `ConfigFormatOptions` {#configformat-protocol-and-configformatoptions}

`ConfigFormat` розширює `Send + Sync`, щоб адаптери могли безпечно спільно використовуватися між потоками всередині `FormatRegistry`:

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

`ConfigFormatOptions` містить публічне поле `payload: ConfigValue`. `empty_options()` будує порожню таблицю; адаптери без налаштовних параметрів викликають `options.require_empty(format_id)`, що повертає `ConfigErrorKind.UnsupportedFeature` для будь-якого непорожнього корисного навантаження.

### `FormatCapabilities` {#formatcapabilities}

Кожне поле `FormatCapabilities` є публічним `Bool`. `default_capabilities()` вмикає `has_null`, `has_heterogeneous_arrays` і `single_root` та встановлює для всіх інших полів `false`:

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

`FormatRegistry` зберігає записи `Shared<dyn ConfigFormat>` під захистом `RwLock`. Операції пошуку клонують дескриптор `Shared` і звільняють блокування читання перед виконанням коду адаптера. Пошук за розширенням, шляхом і MIME нечутливий до регістру ASCII.

| Функція | Сигнатура | Опис |
| --- | --- | --- |
| `registry_new` | `fn registry_new() -> FormatRegistry` | Створює порожній приватний реєстр. |
| `register_format` | `fn register_format(reg: &FormatRegistry, fmt: Shared<dyn ConfigFormat>) -> Result<(), Text>` | Реєструє адаптер; відхиляє дублікати `format_id`. |
| `get_format` | `fn get_format(reg: &FormatRegistry, id: &FormatId) -> Maybe<Shared<dyn ConfigFormat>>` | Пошук за точним `FormatId`. |
| `detect_by_extension` | `fn detect_by_extension(reg: &FormatRegistry, ext: &Text) -> Maybe<Shared<dyn ConfigFormat>>` | Збіг за розширенням (без початкової крапки), без урахування регістру. |
| `detect_by_path` | `fn detect_by_path(reg: &FormatRegistry, path: &Text) -> Maybe<Shared<dyn ConfigFormat>>` | Витягує розширення останнього сегмента шляху та шукає збіг. |
| `detect_by_mime` | `fn detect_by_mime(reg: &FormatRegistry, mime: &Text) -> Maybe<Shared<dyn ConfigFormat>>` | Збіг за зареєстрованим типом MIME, без урахування регістру. |
| `registered_ids` | `fn registered_ids(reg: &FormatRegistry) -> List<FormatId>` | Повертає знімок усіх зареєстрованих значень `FormatId`. |

:::note{title="Застереження щодо деструктора в інтерпретаторі"}
Під інтерпретатором знищення останнього власника `Shared<dyn ConfigFormat>` після успішного пошуку в реєстрі та виклику адаптера наразі повідомляє про помилку очищення.
:::

## Міжформатне перетворення та `LossPolicy` {#cross-format-conversion-and-losspolicy}

`core.configuration.convert` поєднує розбір, перевірку можливостей, приведення типів і серіалізацію:

| Елемент | Сигнатура / Поля | Опис |
| --- | --- | --- |
| `LossPolicy` | `Reject`, `Accept`, `AcceptWithWarnings` | Обирає, чи повинні непідтримувані можливості призначення завершуватися помилкою (`ConfigErrorKind.LossyConversion`), приводитися мовчки або приводитися зі структурованими попередженнями. |
| `ConversionWarning` | `{ public feature: Text, public coerced_to: Text, public path: Text }` | Описує одне приведене значення та його шлях через крапки/індекси (`""` у корені). |
| `ConvertedDocument` | `{ public text: Text, public warnings: List<ConversionWarning> }` | Текст призначення плюс зібрані попередження (порожні за `Reject` та `Accept`). |
| `validate_conversion` | `fn validate_conversion(value: &ConfigValue, dst_caps: &FormatCapabilities) -> List<Text>` | Пробний обхід, що повертає записи `"<path>: <feature>"` (`"<root>: <feature>"` у корені; `"local-date-or-time"` для `ConfigLocalDate`/`ConfigLocalTime`; не виконує рекурсивний спуск у корисні навантаження `ConfigTagged`) для кожного значення, яке буде втрачене; порожній список означає перетворення без втрат. |
| `convert_value_to_text` | `fn convert_value_to_text(value: &ConfigValue, dst: &dyn ConfigFormat, policy: LossPolicy) -> Result<ConvertedDocument, ConfigError>` | Приводить `value` до `dst.capabilities()` згідно з `policy` та перетворює на рядок. |
| `convert_text` | `fn convert_text(source: &Text, src: &dyn ConfigFormat, dst: &dyn ConfigFormat, policy: LossPolicy) -> Result<ConvertedDocument, ConfigError>` | Розбирає `source` за допомогою `src`, а потім запускає `convert_value_to_text` у `dst`. |

Коли `policy` дорівнює `Accept` або `AcceptWithWarnings`, можливості, відсутні в `FormatCapabilities` призначення, приводяться так:

| Вихідний варіант | Перевірена можливість призначення | Приведене подання |
| --- | --- | --- |
| `ConfigNull` | `has_null` | Порожній рядок `""` (`coerced_to: "empty-string"`). |
| `ConfigBytes` | `has_bytes` | Стандартний рядок Base64 із вирівнюванням (`coerced_to: "base64-string"`). |
| `ConfigOffsetDateTime` | `has_offset_datetime` | Рядок RFC 3339 (`coerced_to: "string"`). |
| `ConfigLocalDateTime` / `ConfigLocalDate` / `ConfigLocalTime` | `has_local_datetime` | Рядок RFC 3339 (`coerced_to: "string"`). |
| `ConfigDuration` | `has_duration` | Компактний текст тривалості (`"0s"`, `"Xns"`, `"Xms"`, `"Xs"`, `"Xm"`, `"Xh"`, із початковим `"-"` для від’ємних тривалостей; `coerced_to: "string"`). |
| `ConfigTagged(tag, payload)` | *(завжди зі втратами)* | Знімає тег і рекурсивно приводить `payload` (`coerced_to: "untagged-payload"`). |
| Гетерогенний `ConfigArray` | `has_heterogeneous_arrays` | Масив рядкових значень елементів (`""` для null, `"true"`/`"false"` для булевих значень, десятковий текст для цілих/чисел із рухомою комою, сирий текст для рядків, Base64 для байтів, RFC 3339 для часових типів, компактний текст для тривалостей, нетеговане корисне навантаження для тегованих значень, `[a, b]` для вкладених масивів і `{k=v}` для вкладених таблиць; `coerced_to: "string-array"`). |

## Вбудовані адаптери форматів {#built-in-format-adapters}

### `core.configuration.toml` — TOML 1.0 {#core-configuration-toml-toml-1-0}

`core.configuration.toml` реалізує суворий парсер і серіалізатор [TOML 1.0.0](https://toml.io/en/v1.0.0) із вбудованими обмеженнями ресурсів (глибина 128, рядок 32 MiB, масив 1 000 000 елементів, таблиця 1 000 000 ключів).

- **`TomlValue` (10 варіантів):** `TomlString(Text)`, `TomlInt(Int)`, `TomlFloat(Float)`, `TomlBool(Bool)`, `TomlOffsetDateTime(Rfc3339Time)`, `TomlLocalDateTime(Rfc3339Time)`, `TomlLocalDate(Rfc3339Time)`, `TomlLocalTime(Rfc3339Time)`, `TomlArray(List<TomlValue>)`, `TomlTable(Map<Text, TomlValue>)`.
- **`TomlError` та `TomlErrorKind`:** `TomlError` відкриває `kind(&self) -> &TomlErrorKind`, `position(&self) -> (Int, Int)` (рядок і стовпець у байтах UTF-8 з індексуванням від 1) та `message(&self) -> &Text`, і реалізує `Display`, `Debug`, `PartialEq` і `Eq`. `TomlErrorKind` має 16 варіантів (`UnexpectedEof`, `UnexpectedChar`, `InvalidEscape`, `InvalidNumber`, `InvalidUnicode`, `InvalidDateTime`, `DuplicateKey`, `DepthLimit`, `StringTooLong`, `TableTooLarge`, `ArrayTooLarge`, `TrailingGarbage`, `EmptyKey`, `KeyAfterValue`, `RedefineSuperTable`, `TypeMismatchInArray`).

| Функція | Сигнатура | Опис |
| --- | --- | --- |
| `parse` | `fn parse(source: &Text) -> Result<TomlValue, TomlError>` | Розбирає документ TOML як `TomlValue.TomlTable`. |
| `parse_table` | `fn parse_table(source: &Text) -> Result<Map<Text, TomlValue>, TomlError>` | Розбирає безпосередньо в кореневу мапу таблиці. |
| `stringify` | `fn stringify(value: &TomlValue) -> Text` | Компактне вбудоване подання. |
| `stringify_pretty` | `fn stringify_pretty(value: &TomlValue) -> Text` | Багаторядкова розмітка таблиць із відсортованими ключами/підтаблицями та збереженням порядку елементів масивів таблиць. |
| `to_config_value` | `fn to_config_value(t: &TomlValue) -> ConfigValue` | Вкладення в `ConfigValue` без втрат. |
| `from_config_value` | `fn from_config_value(v: &ConfigValue) -> Result<TomlValue, ConfigError>` | Частковий обернений перехід; відхиляє `ConfigNull`, `ConfigBytes`, `ConfigDuration` і `ConfigTagged` з `UnsupportedFeature`. |
| `toml_format` / `TomlFormat` | `fn toml_format() -> TomlFormat` | Адаптер `ConfigFormat` (`format_id = "toml"`, розширення `"toml"`, MIME `"application/toml"` і `"text/x-toml"`). |
| `register` | `fn register(reg: &FormatRegistry) -> Result<(), Text>` | Реєструє `TomlFormat` у `reg`. |

### `core.configuration.json` — JSON {#core-configuration-json-json}

`core.configuration.json` обгортає `core.encoding.json` як адаптер `ConfigFormat` (`format_id = "json"`, розширення `"json"`, MIME `"application/json"`). На відміну від `core.configuration.toml`, його допоміжні функції перетворення мають префікс `json_`:

| Функція | Сигнатура | Опис |
| --- | --- | --- |
| `json_format` / `JsonFormat` | `fn json_format() -> JsonFormat` | Конструює адаптер `ConfigFormat` для JSON. |
| `json_to_config_value` | `fn json_to_config_value(value: &JsonValue) -> ConfigValue` | Вкладення без втрат із збереженням `JsonInt`, `JsonFloat`, `JsonNull`, масивів та об’єктів. |
| `json_from_config_value` | `fn json_from_config_value(value: &ConfigValue) -> Result<JsonValue, ConfigError>` | Відхиляє нескінченні числа з рухомою комою (`InvalidNumber`) та не-JSON варіанти, як-от байти, дати-часи, тривалості й теговані значення (`UnsupportedFeature`). |
| `from_json_error` | `fn from_json_error(error: JsonError) -> ConfigError` | Перекладає `JsonError` зі збереженням рядка, стовпця, байтового зміщення й повідомлення. |
| `register_json_format` | `fn register_json_format(registry: &FormatRegistry) -> Result<(), Text>` | Реєструє `JsonFormat` у `registry`. |

## Таксономія помилок {#error-taxonomy}

`ConfigError` містить вихідний `format_id`, структурований `kind`, координати джерела (`line` і `column` нумеруються з 1 зі стовпцями в байтах UTF-8; `byte_offset` нумерується з 0), зрозуміле людині `message` та необов’язковий `path` у документі:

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

- `config_err(format_id, kind, line, column, byte_offset, message) -> ConfigError` встановлює `path` у `Maybe.None`.
- `with_path(err: ConfigError, path: Text) -> ConfigError` прикріплює `Maybe.Some(path)`, зберігаючи всі інші поля.
- `category(k: &ConfigErrorKind) -> ConfigErrorCategory` відображає кожен вид на п’ятирівневу `ConfigErrorCategory` (`EcClient`, `EcUpstream`, `EcResource`, `EcConversion`, `EcInternal`). `ConfigError`, `ConfigErrorKind` і `ConfigErrorCategory` усі реалізують `Display`, `Debug`, `PartialEq`, `Eq` та `Clone`.
- `core.configuration.error.config_error_kind_name(k: &ConfigErrorKind) -> Text` повертає канонічне ім’я варіанта. Зауважте, що `config_error_kind_name` міститься в **`core.configuration.error`** і **не** реекспортується в корені `core.configuration`.

### `FormatId` і канонічні помічники {#formatid-and-canonical-helpers}

`FormatId` — це уточнений `Text`, що приймає 1–32 байти ASCII: перший байт має бути малою літерою `a`–`z`, а решта байтів — `a`–`z`, `0`–`9`, `_` або `-`. Він реалізує `PartialEq`, `Eq`, `Clone`, `Hash` і `Debug` безпосередньо поверх свого базового носія `Text`.

`core.configuration.error` (реекспортований у корені) визначає 13 канонічних фабрик `FormatId`: `format_id_toml`, `format_id_json`, `format_id_yaml`, `format_id_jsonc`, `format_id_json5`, `format_id_ini`, `format_id_properties`, `format_id_hcl`, `format_id_hocon`, `format_id_nestedtext`, `format_id_kdl`, `format_id_cue` та `format_id_dhall`. Лише TOML та JSON постачаються із вбудованими адаптерами; решта ідентифікаторів зарезервовані для користувацьких адаптерів, зареєстрованих у `FormatRegistry`.

### Варіанти `ConfigErrorKind` {#configerrorkind-variants}

| Група | `ConfigErrorCategory` | Варіанти |
| --- | --- | --- |
| Синтаксичні | `EcClient` | `UnexpectedEof`, `UnexpectedChar`, `InvalidEscape`, `InvalidNumber`, `InvalidUnicode`, `InvalidDateTime`, `InvalidDuration`, `InvalidIndent`, `InvalidEncoding`, `TrailingGarbage` |
| Структурні | `EcClient` | `EmptyKey`, `DuplicateKey`, `KeyAfterValue`, `RedefineSuperTable`, `TypeMismatchInArray`, `UnclosedBlock` |
| Семантичні / схеми | `EcClient` | `SchemaViolation`, `RefinementViolation`, `UnknownField`, `ValueOutOfRange`, `InvalidReference`, `CircularReference` |
| Обмеження ресурсів | `EcResource` | `DepthLimit`, `StringTooLong`, `TableTooLarge`, `ArrayTooLarge`, `TotalSizeExceeded` |
| Перетворення | `EcConversion` | `LossyConversion`, `UnsupportedFeature` |
| Ввід-вивід | `EcUpstream` | `IoFileNotFound`, `IoPermissionDenied`, `IoOther` |

## Опрацьовані приклади TOML ↔ JSON {#worked-toml-json-examples}

### Пряма композиція адаптерів (підмножина без втрат) {#direct-adapter-composition-lossless-subset}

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

### Перетворення з перевіркою можливостей та попередженнями {#capability-checked-conversion-with-warnings}

Коли документ TOML містить нативну дату-час (якої немає в JSON), `LossPolicy.AcceptWithWarnings` приводить її до рядка RFC 3339 і повідомляє точний шлях у документі:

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

### Накладання конфігурації та змінних середовища {#layering-configuration-and-environment-variables}

Використовуйте `merge_values` / `merge_tables`, щоб накладати типові значення, налаштування з файлів і перевизначення середовища без мутації вхідних даних (`core.configuration` не містить вбудованого зв’язувача типізованих схем або інтерполятора шаблонів):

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

| Файл | Статус | Примітки |
| --- | --- | --- |
| `error.vr` | **partial** | [core-tests/configuration/error](https://github.com/verum-lang/verum/tree/main/core-tests/configuration/error) — `FormatId`, `ConfigErrorKind`, `ConfigErrorCategory`, `category`, `config_err` та `with_path`. |
| `value.vr` | **partial** | [core-tests/configuration/value](https://github.com/verum-lang/verum/tree/main/core-tests/configuration/value) та [core-tests/configuration/merge](https://github.com/verum-lang/verum/tree/main/core-tests/configuration/merge) — предикати, отримувачі, рекурсивні `Clone`/`Debug`/`Eq` для `ConfigValue` та `merge_values`/`merge_tables`. |
| `format.vr` | **partial** | [core-tests/configuration/format](https://github.com/verum-lang/verum/tree/main/core-tests/configuration/format) та [core-tests/configuration/registry](https://github.com/verum-lang/verum/tree/main/core-tests/configuration/registry) — параметри протоколу та можливості покриті в інтерпретаторі; очищення `Shared<dyn ConfigFormat>` відстежується окремо. |
| `convert.vr` | **partial** | [core-tests/configuration/convert](https://github.com/verum-lang/verum/tree/main/core-tests/configuration/convert) — валідація, приведення `LossPolicy` та діагностика вкладених шляхів. |
| `toml.vr` | **partial** | [core-tests/configuration/toml](https://github.com/verum-lang/verum/tree/main/core-tests/configuration/toml) — парсер TOML 1.0, форматувальний записувач, шляхи таблиць і фікстури маніфестів. |
| `json.vr` | **partial** | [core-tests/configuration/json](https://github.com/verum-lang/verum/tree/main/core-tests/configuration/json) — повний цикл адаптера JSON і переклад помилок. |

## Див. також {#see-also}

- [`core.encoding`](/uk/docs/stdlib/encoding) — базові кодеки JSON та Base64.
- [`core.time`](/uk/docs/stdlib/time) — носії `Rfc3339Time` і `Duration`, вбудовані в `ConfigValue`.
- [`core.cog`](/uk/docs/stdlib/cog) — маніфести пакетів, розібрані за допомогою `core.configuration.toml`.
- [`core.base`](/uk/docs/stdlib/base) — `core.base.env.vars()` для накладання змінних середовища процесу.
